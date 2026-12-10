import { promisify } from 'node:util';
import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { Pool } from 'pg';

const API_BASE_URL = process.env.API_BASE_URL ?? 'http://api:3001';
const DATABASE_URL = process.env.DATABASE_URL;
const expectedFlag = (process.env.EXPECTED_LEDGER_FLAG ?? 'true') === 'true';
if (!DATABASE_URL) throw new Error('DATABASE_URL is required for the isolated test runner');

const scrypt = promisify(scryptCallback);
const adminId = '66666666-6666-4666-8666-666666666666';
const studentId = '77777777-7777-4777-8777-777777777777';
const adminEmail = 'slice67-admin@synthetic.proofpath.invalid';
const studentEmail = 'slice67-student@synthetic.proofpath.invalid';
const password = process.env.SLICE67_TEST_PASSWORD;
if (!password) throw new Error('SLICE67_TEST_PASSWORD is required for the isolated test runner');
const claimId = 'S62-C001';
const entityId = 'programme:ca:ubc:vancouver:computer-science:bsc';
const sourceId = 'S62-UBC-CS';
const evidenceSha256 = 'd245b15fef2530d14d833d0305017f881f022e4199ba83c39220bcd039fb2e92';

function assert(condition, message) { if (!condition) throw new Error(message); }
async function passwordHash(value) {
  const salt = randomBytes(16).toString('base64url');
  const result = await scrypt(value, salt, 64);
  return `scrypt$${salt}$${Buffer.from(result).toString('hex')}`;
}
function parseCookies(response, jar) {
  for (const value of response.headers.getSetCookie?.() ?? []) {
    const [pair] = value.split(';');
    const [name, ...parts] = pair.split('=');
    if (name && parts.length) jar[name] = parts.join('=');
  }
}
function cookieHeader(jar) { return Object.entries(jar).map(([name, value]) => `${name}=${value}`).join('; '); }
async function http(jar, path, options = {}) {
  const headers = new Headers(options.headers ?? {});
  headers.set('accept', 'application/json');
  if (options.body !== undefined) headers.set('content-type', 'application/json');
  const cookies = cookieHeader(jar);
  if (cookies) headers.set('cookie', cookies);
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) });
  parseCookies(response, jar);
  let body = null;
  const text = await response.text();
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
  return { status: response.status, headers: response.headers, body };
}
function csrf(jar) { return jar.pp_csrf ?? ''; }
async function token(jar) { const response = await http(jar, '/api/auth/csrf'); assert(response.status === 200, `CSRF bootstrap failed: ${response.status}`); return response.body.csrfToken; }
async function login(jar, email) {
  const tokenValue = await token(jar);
  const response = await http(jar, '/api/auth/login', { method: 'POST', headers: { 'x-csrf-token': tokenValue }, body: { email, password } });
  assert(response.status === 200, `Login failed for ${email}: ${response.status}`);
  assert(response.body.user?.email === email, 'Login returned the wrong synthetic identity');
  return response;
}

const pool = new Pool({ connectionString: DATABASE_URL, max: 3 });
const adminJar = {}; const studentJar = {}; const anonymousJar = {};
try {
  await pool.query('SELECT 1');
  const hash = await passwordHash(password);
  await pool.query(`INSERT INTO users(id,email,password_hash,role,age_band,terms_accepted_at) VALUES ($1,$2,$3,'admin','18_plus',now()),($4,$5,$3,'student','18_plus',now())`, [adminId, adminEmail, hash, studentId, studentEmail]);
  for (const id of [adminId, studentId]) {
    await pool.query('INSERT INTO student_profiles(user_id) VALUES ($1)', [id]);
    await pool.query('INSERT INTO onboarding_progress(user_id) VALUES ($1)', [id]);
    await pool.query('INSERT INTO user_preferences(user_id) VALUES ($1)', [id]);
  }

  const health = await http(anonymousJar, '/api/health/readiness');
  assert(health.status === 200 && health.body.database === 'connected', 'API readiness did not report a connected database');
  const anonymous = await http(anonymousJar, '/api/admin/catalogue-review/workbench');
  assert(anonymous.status === 401, `Anonymous reviewer access expected 401, got ${anonymous.status}`);
  await login(studentJar, studentEmail);
  const studentWorkbench = await http(studentJar, '/api/admin/catalogue-review/workbench');
  assert(studentWorkbench.status === 403, `Student reviewer access expected 403, got ${studentWorkbench.status}`);
  await login(adminJar, adminEmail);
  const workbench = await http(adminJar, '/api/admin/catalogue-review/workbench');
  assert(workbench.status === 200, `Admin workbench expected 200, got ${workbench.status}`);
  const timelineBefore = await http(adminJar, `/api/admin/catalogue-review/decisions/claim/${claimId}`);
  assert(timelineBefore.status === (expectedFlag ? 200 : 503), 'Feature-flag GET behavior did not match the isolated configuration');
  const beforeCounts = await pool.query(`SELECT (SELECT count(*) FROM reviewer_decision_ledger)::int AS decisions, (SELECT count(*) FROM audit_events WHERE action='catalogue.reviewer_decision')::int AS audit_events`);

  const decision = { referenceType: 'claim', referenceId: claimId, entityId, sourceId, decisionType: 'REQUEST_MORE_EVIDENCE', rationale: 'Synthetic reviewer requested the missing country-selector evidence.', evidenceSha256, reviewerId: studentId, auditMetadata: { fixture: 'slice67' } };
  const missingCsrf = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', body: decision });
  assert(missingCsrf.status === 403, `Mutation without CSRF expected 403, got ${missingCsrf.status}`);
  const post = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(adminJar) }, body: decision });
  assert(post.status === (expectedFlag ? 201 : 503), `Feature-flag POST behavior mismatch: ${post.status}`);

  const result = { schema: 'proofpath.slice67.http-rehearsal.v1', api_base_url: API_BASE_URL, expected_flag: expectedFlag, synthetic_only: true, anonymous_rejected: anonymous.status === 401, student_rejected: studentWorkbench.status === 403, admin_workbench_status: workbench.status, csrf_rejected: missingCsrf.status === 403, post_status: post.status, database_write_expected: expectedFlag, before_counts: beforeCounts.rows[0] };
  if (expectedFlag) {
    assert(post.body.decision.reviewer_id === adminId, 'Server-derived reviewer identity was not preserved');
    const first = post.body.decision;
    const firstTimeline = await http(adminJar, `/api/admin/catalogue-review/decisions/claim/${claimId}`);
    assert(firstTimeline.status === 200 && firstTimeline.body.decisions.length === 1, 'Persisted decision timeline missing first decision');
    const supersede = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(adminJar) }, body: { ...decision, decisionType: 'REJECT_CLAIM', rationale: 'Synthetic correction after a second evidence review.', supersedesDecisionId: first.decision_id } });
    assert(supersede.status === 201, `Superseding decision expected 201, got ${supersede.status}`);
    const timeline = await http(adminJar, `/api/admin/catalogue-review/decisions/claim/${claimId}`);
    assert(timeline.status === 200 && timeline.body.decisions.length === 2, 'Superseding decision did not preserve two-row history');
    assert(timeline.body.decisions[0].decision_id === first.decision_id && timeline.body.decisions[1].supersedes_decision_id === first.decision_id, 'Superseding references are incorrect');
    const stale = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(adminJar) }, body: { ...decision, rationale: 'Synthetic stale evidence rejection.', evidenceSha256: 'b'.repeat(64), supersedesDecisionId: supersede.body.decision.decision_id } });
    assert(stale.status === 409, `Stale evidence expected 409, got ${stale.status}`);
    const invalidType = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(adminJar) }, body: { ...decision, decisionType: 'NOT_A_DECISION' } });
    assert(invalidType.status === 400, `Invalid decision type expected 400, got ${invalidType.status}`);
    const missingRationale = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(adminJar) }, body: { ...decision, rationale: 'no' } });
    assert(missingRationale.status === 400, `Missing rationale expected 400, got ${missingRationale.status}`);
    const unknownClaim = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(adminJar) }, body: { ...decision, referenceId: 'UNKNOWN-SYNTHETIC-CLAIM', rationale: 'Synthetic unknown claim rejection.' } });
    assert(unknownClaim.status === 400, `Unknown claim expected 400, got ${unknownClaim.status}`);
    const entityMismatch = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(adminJar) }, body: { ...decision, entityId: 'programme:synthetic:mismatch', rationale: 'Synthetic entity mismatch rejection.' } });
    assert(entityMismatch.status === 400, `Entity mismatch expected 400, got ${entityMismatch.status}`);
    const duplicate = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(adminJar) }, body: { referenceType: 'duplicate', referenceId: 'D62-001', entityId, sourceId, decisionType: 'CONFIRM_DUPLICATE', rationale: 'Synthetic duplicate relationship confirmation.', evidenceSha256, auditMetadata: { fixture: 'slice67' } } });
    assert(duplicate.status === 201, `Duplicate relationship decision expected 201, got ${duplicate.status}`);
    const studentPost = await http(studentJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(studentJar) }, body: decision });
    assert(studentPost.status === 403, `Student mutation expected 403, got ${studentPost.status}`);
    let rateLimited = false;
    for (let attempt = 0; attempt < 36; attempt += 1) {
      const probe = await http(adminJar, '/api/admin/catalogue-review/decisions', { method: 'POST', headers: { 'x-csrf-token': csrf(adminJar) }, body: decision });
      if (probe.status === 429) { rateLimited = true; break; }
    }
    assert(rateLimited, 'Reviewer decision rate limit was not reached within the bounded probe');
    const directUpdate = await pool.query('SELECT id FROM reviewer_decision_ledger WHERE reference_id=$1 ORDER BY created_at LIMIT 1', [claimId]);
    let updateRejected = false; try { await pool.query('UPDATE reviewer_decision_ledger SET rationale=$1 WHERE id=$2', ['forbidden synthetic mutation', directUpdate.rows[0].id]); } catch { updateRejected = true; }
    assert(updateRejected, 'Direct UPDATE was not rejected by the append-only trigger');
    let deleteRejected = false; try { await pool.query('DELETE FROM reviewer_decision_ledger WHERE id=$1', [directUpdate.rows[0].id]); } catch { deleteRejected = true; }
    assert(deleteRejected, 'Direct DELETE was not rejected by the append-only trigger');
    let foreignKeyRejected = false; try { await pool.query('DELETE FROM users WHERE id=$1', [adminId]); } catch { foreignKeyRejected = true; }
    assert(foreignKeyRejected, 'Reviewer foreign-key restriction was not enforced');
    const counts = await pool.query(`SELECT (SELECT count(*) FROM reviewer_decision_ledger)::int AS decisions, (SELECT count(*) FROM audit_events WHERE action='catalogue.reviewer_decision')::int AS audit_events, (SELECT count(*) FROM schema_migrations)::int AS migrations, (SELECT max(name) FROM schema_migrations) AS latest`);
    result.database_assertions = { ...counts.rows[0], rate_limit_reached: rateLimited, append_only_update_rejected: updateRejected, append_only_delete_rejected: deleteRejected, reviewer_foreign_key_rejected: foreignKeyRejected };
  } else {
    const afterDisabled = await pool.query(`SELECT (SELECT count(*) FROM reviewer_decision_ledger)::int AS decisions, (SELECT count(*) FROM audit_events WHERE action='catalogue.reviewer_decision')::int AS audit_events`);
    assert(JSON.stringify(afterDisabled.rows[0]) === JSON.stringify(beforeCounts.rows[0]), 'Disabled feature flag changed reviewer ledger state');
    result.database_assertions = { ...afterDisabled.rows[0], disabled_no_ledger_write: true };
  }
  console.log(JSON.stringify(result));
} finally {
  await pool.end();
}
