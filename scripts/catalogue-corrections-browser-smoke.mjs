import { createHash, randomBytes } from 'node:crypto';
import { mkdir, access, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import AxeBuilder from '@axe-core/playwright';
import { chromium, request } from 'playwright';

const base = process.env.CATALOGUE_CORRECTIONS_BASE ?? 'http://127.0.0.1:4183';
const databaseUrl = process.env.DATABASE_URL;
const parsedDatabase = databaseUrl ? new URL(databaseUrl) : null;
const artifactDir = resolve(process.env.CATALOGUE_CORRECTIONS_ARTIFACT_DIR ?? 'artifacts/v31/browser-catalogue-corrections-20261212');
if (!parsedDatabase || !['127.0.0.1', 'localhost', '::1'].includes(parsedDatabase.hostname) || !parsedDatabase.pathname.includes('proofpath_test_corrections')) {
  throw new Error('Catalogue correction browser QA requires a loopback-only correction scratch database.');
}
const parsedBase = new URL(base);
if (parsedBase.protocol !== 'http:' || parsedBase.hostname !== '127.0.0.1' || !parsedBase.port) throw new Error('Catalogue correction browser QA may only use a local loopback HTTP app.');
try { await access(artifactDir); throw new Error(`Refusing to overwrite existing evidence at ${artifactDir}.`); }
catch (error) { if (error instanceof Error && error.message.startsWith('Refusing')) throw error; }
await mkdir(artifactDir, { recursive: true });

const pool = new Pool({ connectionString: databaseUrl, max: 2 });
const browser = await chromium.launch({ headless: true });
const suffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
const fixture = { studentId: '', secondStudentId: '', adminId: '', universityId: '', sourceId: '', reportId: '' };
const summary = { schema: 'proofpath.catalogue-corrections-browser-smoke.v1', syntheticOnly: true, localOnly: true, status: 'FAIL', checks: [] };
let student, secondStudent, admin;

async function createAccount(label, role = 'student') {
  const context = await request.newContext({ baseURL: base });
  const csrf = await context.get('/api/auth/csrf');
  if (!csrf.ok()) throw new Error(`CSRF initialization failed (${csrf.status()}).`);
  const { csrfToken } = await csrf.json();
  const password = `Local-QA-${randomBytes(18).toString('base64url')}-71!`;
  const email = `correction-${label}-${suffix}@proofpath.invalid`;
  const created = await context.post('/api/auth/register', { headers: { 'x-csrf-token': csrfToken }, data: { email, password, termsAccepted: true } });
  if (created.status() !== 201) throw new Error(`Synthetic ${role} registration failed (${created.status()}).`);
  const id = String((await created.json()).user.id);
  if (role === 'admin') await pool.query("UPDATE users SET role='admin' WHERE id=$1", [id]);
  const identity = await context.get('/api/auth/me');
  if (!identity.ok() || (await identity.json()).user.role !== role) throw new Error(`Synthetic ${role} account could not be verified from its authenticated session.`);
  return { id, email, storageState: await context.storageState(), api: context };
}

async function createPublishedUniversity() {
  const name = `Synthetic Correction Browser University ${suffix}`;
  const university = await pool.query("INSERT INTO universities(official_name,country_code,city,institution_type,status,verification_status) VALUES($1,'FI','Helsinki','synthetic QA fixture','in_review','unverified') RETURNING id", [name]);
  fixture.universityId = String(university.rows[0].id);
  const source = await pool.query("INSERT INTO university_sources(university_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic local browser source','official','officially_verified',now(),'permitted') RETURNING id", [fixture.universityId, `https://example.invalid/${suffix}/university`]);
  fixture.sourceId = String(source.rows[0].id);
  for (const [field, value] of [['official_name', name], ['country_code', 'FI'], ['recognition_status', 'Synthetic test fixture; not a real institution']]) {
    await pool.query("INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [fixture.universityId, fixture.sourceId, field, value]);
  }
  const snapshotBytes=Buffer.from('<!doctype html><title>Synthetic browser-only test source</title>');
  const snapshotSha256=createHash('sha256').update(snapshotBytes).digest('hex');
  const review=await pool.query("INSERT INTO catalogue_source_reviews(education_source_id,outcome,checked_at,next_review_at,reviewed_by,evidence_note,snapshot_sha256) VALUES($1,'verified',now(),now()+interval '30 days',$2,'Synthetic browser fixture only',$3) RETURNING id",[fixture.sourceId,fixture.adminId,snapshotSha256]);
  await pool.query("INSERT INTO catalogue_source_review_snapshots(source_review_id,file_name,media_type,snapshot_bytes,sha256,created_by) VALUES($1,'synthetic-browser-source.html','text/html',$2,$3,$4)",[review.rows[0].id,snapshotBytes,snapshotSha256,fixture.adminId]);
  for(const [fieldName,fieldValue] of [['official_name',name],['country_code','FI'],['recognition_status','Synthetic test fixture; not a real institution']]){
    const referenceId='catalogue:universities:'+fixture.universityId+':'+fieldName;
    await pool.query("INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,audit_metadata) VALUES('claim',$1,$2,$3,'APPROVE_CLAIM','Synthetic browser test evidence only',$4,$5::jsonb)",
      [referenceId,fixture.universityId,fixture.adminId,snapshotSha256,JSON.stringify({fieldName,fieldValue,sourceId:fixture.sourceId,sourceReviewId:review.rows[0].id})]);
  }
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [fixture.universityId]);
  return name;
}

try {
  const dbState = await pool.query('SELECT current_database() AS database_name, count(*)::int AS migrations FROM schema_migrations');
  if (dbState.rows[0].database_name !== parsedDatabase.pathname.slice(1) || dbState.rows[0].migrations < 43) throw new Error('Expected isolated local database with all current migrations.');
  [student, secondStudent, admin] = await Promise.all([
    createAccount('student'), createAccount('other-student'), createAccount('admin', 'admin'),
  ]);
  fixture.studentId = student.id; fixture.secondStudentId = secondStudent.id; fixture.adminId = admin.id;
  const recordName = await createPublishedUniversity();
  const studentContext = await browser.newContext({ storageState: student.storageState, viewport: { width: 390, height: 900 } });
  const studentPage = await studentContext.newPage();
  const browserErrors = [];
  studentPage.on('pageerror', error => browserErrors.push(error.message));
  await studentPage.goto(`${base}/app/universities/${fixture.universityId}`, { waitUntil: 'domcontentloaded' });
  await studentPage.getByRole('heading', { name: recordName }).waitFor({ state: 'visible', timeout: 10000 });
  await studentPage.getByRole('heading', { name: 'See something that needs review?' }).waitFor({ state: 'visible', timeout: 10000 });
  const viewportResults = [];
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await studentPage.setViewportSize({ width, height: 900 });
    const dimensions = await studentPage.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    viewportResults.push({ ...dimensions, noHorizontalOverflow: dimensions.scrollWidth <= dimensions.width });
  }
  if (viewportResults.some(result => !result.noHorizontalOverflow)) throw new Error(`Catalogue detail overflowed at one or more viewport sizes: ${JSON.stringify(viewportResults)}`);
  await studentPage.getByLabel('What should be reviewed?').selectOption('incorrect_information');
  await studentPage.getByLabel('Catalogue field').selectOption('official_name');
  await studentPage.getByLabel('Related source (optional)').selectOption(fixture.sourceId);
  const privateExplanation = 'The official university page appears to use a different institution name.';
  await studentPage.getByLabel('Explain what needs checking').fill(privateExplanation);
  await studentPage.getByRole('button', { name: 'Submit for review' }).click();
  await studentPage.getByText('Your report was sent for human review.', { exact: false }).waitFor({ state: 'visible', timeout: 10000 });
  const submittedStatus = await student.api.get(`/api/catalogue/corrections/status?type=university&recordId=${fixture.universityId}`);
  if ((await submittedStatus.json()).status !== 'under_review') throw new Error('Public status did not update after the student report was accepted.');
  const ownReports = await student.api.get(`/api/catalogue/corrections/mine?type=university&recordId=${fixture.universityId}`);
  const owned = await ownReports.json();
  fixture.reportId = String(owned.reports?.[0]?.id ?? '');
  if (!fixture.reportId || owned.reports.length !== 1 || owned.reports[0].explanation !== privateExplanation) throw new Error('The student could not retrieve their own private correction report.');
  const otherReports = await secondStudent.api.get('/api/catalogue/corrections/mine');
  if ((await otherReports.json()).reports.length !== 0) throw new Error('A second student could see another account’s private correction report.');
  await studentPage.setViewportSize({ width: 390, height: 900 });
  await studentPage.waitForTimeout(300);
  const studentA11y = await new AxeBuilder({ page: studentPage }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  if (studentA11y.violations.length) throw new Error(`Student correction panel accessibility violations: ${JSON.stringify(studentA11y.violations.map(item=>({id:item.id,impact:item.impact,nodes:item.nodes.map(node=>({target:node.target,html:node.html,summary:node.failureSummary}))})))}`);
  await studentPage.screenshot({ path: resolve(artifactDir, 'student-correction-form-390.png') });
  summary.checks.push({ name: 'student field/source-specific correction submission and account privacy', pass: true });
  summary.checks.push({ name: 'student university detail responsive viewports', measurements: viewportResults, pass: true });

  const adminContext = await browser.newContext({ storageState: admin.storageState, viewport: { width: 1280, height: 900 } });
  const adminPage = await adminContext.newPage();
  adminPage.on('pageerror', error => browserErrors.push(error.message));
  await adminPage.goto(`${base}/app/admin/corrections`, { waitUntil: 'domcontentloaded' });
  await adminPage.getByRole('heading', { name: 'Catalogue correction reports' }).waitFor({ state: 'visible', timeout: 10000 });
  await adminPage.getByRole('heading', { name: recordName }).waitFor({ state: 'visible', timeout: 10000 });
  const adminReportCard = adminPage.locator('.catalog-correction-admin-card').filter({ hasText: recordName });
  await adminReportCard.getByText(privateExplanation, { exact: false }).waitFor({ state: 'visible', timeout: 10000 });
  const adminA11y = await new AxeBuilder({ page: adminPage }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  if (adminA11y.violations.length) throw new Error(`Admin correction queue accessibility violations: ${JSON.stringify(adminA11y.violations.map(item=>({id:item.id,impact:item.impact,nodes:item.nodes.map(node=>({target:node.target,html:node.html,summary:node.failureSummary}))})))}`);
  await adminReportCard.getByLabel('Reviewer rationale').fill('Administrator started checking the official source linked by the student.');
  await adminReportCard.getByRole('button', { name: /Start or reopen/ }).click();
  await adminReportCard.locator('.correction-status-tag').getByText('under review', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  await adminReportCard.getByLabel('Reviewer rationale').fill('Checked the linked source; the report is recorded for catalogue editor follow-up.');
  await adminReportCard.getByRole('button', { name: /Resolve/ }).click();
  await adminPage.getByText('Report status saved: resolved.', { exact: false }).waitFor({ state: 'visible', timeout: 10000 });
  const publicStatusAfterReview = await student.api.get(`/api/catalogue/corrections/status?type=university&recordId=${fixture.universityId}`);
  if ((await publicStatusAfterReview.json()).status !== 'reviewed') throw new Error('The public status did not reflect the completed administrator review.');
  const privateStatus = await student.api.get(`/api/catalogue/corrections/mine?type=university&recordId=${fixture.universityId}`);
  const finalPrivateReport = (await privateStatus.json()).reports[0];
  if (finalPrivateReport.history.at(-1)?.to_status !== 'resolved' || finalPrivateReport.explanation !== privateExplanation) throw new Error('The student-visible report history did not retain the reviewed status.');
  const publication = await pool.query('SELECT status,verification_status FROM universities WHERE id=$1', [fixture.universityId]);
  if (publication.rows[0].status !== 'published' || publication.rows[0].verification_status !== 'officially_verified') throw new Error('Correction review unexpectedly changed catalogue publication or verification state.');
  await adminPage.screenshot({ path: resolve(artifactDir, 'admin-correction-queue-1280.png'), fullPage: true });
  const adminMobile = [];
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await adminPage.setViewportSize({ width, height: 900 });
    const dimensions = await adminPage.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    adminMobile.push({ ...dimensions, noHorizontalOverflow: dimensions.scrollWidth <= dimensions.width });
  }
  if (adminMobile.some(result => !result.noHorizontalOverflow)) throw new Error(`Admin correction queue overflowed at one or more viewport sizes: ${JSON.stringify(adminMobile)}`);
  summary.checks.push({ name: 'administrator review, public-safe status, and unchanged catalogue publication', pass: true });
  summary.checks.push({ name: 'administrator correction queue responsive viewports', measurements: adminMobile, pass: true });
  summary.checks.push({ name: 'student and administrator correction views pass Axe WCAG 2.1 AA tagged rules', studentViolations: studentA11y.violations.length, adminViolations: adminA11y.violations.length, pass: true });
  if (browserErrors.length) throw new Error(`Browser runtime errors: ${JSON.stringify(browserErrors)}`);
  summary.browserErrors = browserErrors;
  await adminPage.setViewportSize({ width: 390, height: 900 });
  await adminPage.screenshot({ path: resolve(artifactDir, 'admin-correction-mobile-390.png') });
  await adminContext.close();
  await studentContext.close();
  summary.status = 'PASS';
} finally {
  await browser.close();
  await Promise.all([student?.api?.dispose(), secondStudent?.api?.dispose(), admin?.api?.dispose()].filter(Boolean));
  await pool.end();
}

await writeFile(resolve(artifactDir, 'catalogue-corrections-browser-smoke.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ status: summary.status, checks: summary.checks.length, artifact: artifactDir }, null, 2));
if (summary.status !== 'PASS') process.exitCode = 1;
