import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import pg from 'pg';
import { chromium } from 'playwright';

const { Pool } = pg;
const baseUrl = (process.env.PROOFPATH_E2E_BASE_URL ?? 'http://127.0.0.1:4175').replace(/\/$/, '');
const databaseUrl = process.env.DATABASE_URL;
const expectedDatabase = process.env.PROOFPATH_E2E_DATABASE ?? 'proofpath_test';
const model = process.env.AI_MODEL ?? 'qwen3.5:4b';
execFileSync(process.execPath, ['scripts/verify-ollama-loopback.mjs'], { stdio: 'inherit' });
if (!databaseUrl) throw new Error('DATABASE_URL must target the disposable local ProofPath test database.');
const dbUrl = new URL(databaseUrl);
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
if (!localHosts.has(dbUrl.hostname)) throw new Error('Refusing browser E2E fixture writes: DATABASE_URL is not loopback.');
if (decodeURIComponent(dbUrl.pathname.replace(/^\//, '')) !== expectedDatabase) throw new Error(`Refusing browser E2E fixture writes: expected database ${expectedDatabase}.`);
if (!['http://127.0.0.1:4175', 'http://localhost:4175'].includes(baseUrl)) throw new Error('Refusing browser E2E: use the local Vite URL on port 4175.');

const pool = new Pool({ connectionString: databaseUrl, max: 2 });
const runId = randomUUID();
const fixtureName = `Synthetic Ollama QA ${runId}`;
const candidateName = `Private Candidate QA ${randomUUID()}`;
const privateScholarshipName = `Private Scholarship QA ${randomUUID()}`;
const privateCity = `PRIVATE_CITY_${runId}`;
const bulkRunId = randomUUID();
const bulkNames = [`Synthetic Bulk Review ${bulkRunId} University A`, `Synthetic Bulk Review ${bulkRunId} University B`];
const email = `ollama-browser-${runId}@proofpath.invalid`;
const password = `Local-QA-${randomUUID()}-Password-77`;
const universityIds = [];
const bulkSourceIds = [];
let userId = null;
let browser = null;

async function insertUniversity({ name, city, status }) {
  const row = await pool.query(
    "INSERT INTO universities(official_name,country_code,city,institution_type,description,status,verification_status) VALUES($1,$2,$3,$4,$5,'in_review','unverified') RETURNING id",
    [name, 'FI', city, 'synthetic test fixture', 'Synthetic local browser test only.'],
  );
  const id = row.rows[0].id;
  universityIds.push(id);
  if (status === 'published') {
    const source = await pool.query(
      "INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,$3,'Synthetic QA fixture','official','officially_verified',now(),'permitted') RETURNING id",
      [id, `https://copilot.example.invalid/${runId}`, 'Synthetic local Copilot source'],
    );
    for (const [field, value] of [['official_name', name], ['country_code', 'FI'], ['city', city], ['recognition_status', 'Synthetic local test recognition only']]) {
      await pool.query(
        "INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())",
        [id, source.rows[0].id, field, value],
      );
    }
    await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now(),lifecycle_state='PUBLISHED' WHERE id=$1", [id]);
  }
  return id;
}

async function insertBulkReviewCandidates() {
  for (const name of bulkNames) {
    const university = await pool.query(
      "INSERT INTO universities(official_name,country_code,institution_type,description,status,verification_status) VALUES($1,'FI','synthetic local QA fixture','Disposable bulk review browser test.','in_review','unverified') RETURNING id",
      [name],
    );
    universityIds.push(university.rows[0].id);
    const source = await pool.query(
      "INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,source_use_classification) VALUES($1,'https://bulk.example.invalid/ugc-directory','Synthetic shared source page','Synthetic local QA fixture','official','unverified','permitted') RETURNING id",
      [university.rows[0].id],
    );
    bulkSourceIds.push(source.rows[0].id);
  }
}

async function main() {
  const dbIdentity = await pool.query('SELECT current_database() AS database_name');
  assert.equal(dbIdentity.rows[0].database_name, expectedDatabase);

  await insertUniversity({ name: fixtureName, city: 'Helsinki', status: 'published' });
  await insertUniversity({ name: candidateName, city: privateCity, status: 'in_review' });
  await insertBulkReviewCandidates();
  await pool.query("INSERT INTO scholarships(title,organization,country_code,degree_level,status,verification_status) VALUES($1,'Synthetic private QA provider','FI','Bachelor','in_review','unverified')", [privateScholarshipName]);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));

  await page.goto(`${baseUrl}/register`, { waitUntil: 'networkidle' });
  await page.getByLabel('Full name').fill('Synthetic Ollama QA Student');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('checkbox').check();
  const registration = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/api/auth/register'), { timeout: 20_000 });
  await page.getByRole('button', { name: 'Create account' }).click();
  const registrationResponse = await registration;
  assert.equal(registrationResponse.status(), 201);
  userId = (await registrationResponse.json()).user.id;
  await pool.query('UPDATE student_profiles SET education_level=$2,country_code=$3 WHERE user_id=$1', [userId, 'Academic details incomplete', 'BD']);
  await pool.query("INSERT INTO pathfinder_preferences(user_id,degree_level,subject,preferred_countries,funding_needed,current_step) VALUES($1,'Masters','Computer Science','[\"CA\"]'::jsonb,true,'preferences')", [userId]);
  await page.waitForURL(/\/onboarding(?:\?|$)/, { timeout: 20_000 });
  await page.goto(`${baseUrl}/app/copilot`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'ProofPath Copilot' }).waitFor();
  await page.getByText('LOCAL OLLAMA', { exact: true }).waitFor({ timeout: 20_000 });

  const status = await page.request.get(`${baseUrl}/api/copilot/status`);
  assert.equal(status.status(), 200);
  const statusJson = await status.json();
  assert.deepEqual({ provider: statusJson.ai.provider, model: statusJson.ai.model, liveInvocation: statusJson.ai.liveInvocation }, { provider: 'ollama', model, liveInvocation: true });

  const forbiddenAdmin = await page.request.get(`${baseUrl}/api/admin/copilot/usage`);
  assert.equal(forbiddenAdmin.status(), 403, 'student must not access administrator usage data');

  async function ask(question) {
    const startedAt = performance.now();
    const previous = await page.locator('article.message-assistant').count();
    await page.getByRole('textbox', { name: 'Ask ProofPath Copilot' }).fill(question);
    const streamResponse = page.waitForResponse(response => response.request().method() === 'POST' && response.url().includes('/api/copilot/conversations/') && response.url().endsWith('/messages/stream'), { timeout: 130_000 });
    await page.getByRole('button', { name: 'Ask Copilot' }).click();
    const response = await streamResponse;
    assert.equal(response.status(), 200, `Copilot stream returned ${response.status()}`);
    assert.match(response.headers()['content-type'] ?? '', /text\/event-stream/i);
    const article = page.locator('article.message-assistant').nth(previous);
    try {
      await article.waitFor({ timeout: 10_000 });
    } catch (error) {
      const diagnostic = (await page.locator('.copilot-center-body').innerText().catch(() => 'unavailable')).replace(/\s+/g, ' ').slice(-1200);
      throw new Error(`Student Copilot did not render a response article. UI tail: ${diagnostic}`, { cause: error });
    }
    const uiRenderedMs = Math.round(performance.now() - startedAt);
    await response.finished();
    const apiStreamCompletedMs = Math.round(performance.now() - startedAt);
    await page.getByRole('button', { name: 'Ask Copilot' }).waitFor({ state: 'visible', timeout: 130_000 });
    return { article, response, uiRenderedMs, apiStreamCompletedMs };
  }

  const normal = await ask(`Where is ${fixtureName} located?`);
  const citationLinks = await normal.article.locator('a[href]').evaluateAll(links => links.map(link => link.href));
  assert.ok(citationLinks.includes(`https://copilot.example.invalid/${runId}`), `Expected official source citation; rendered links were ${JSON.stringify(citationLinks)}; article text: ${(await normal.article.innerText()).replace(/\s+/g, ' ').trim()}`);
  const normalText = (await normal.article.innerText()).replace(/\s+/g, ' ').trim();
  assert.match(normalText, /Helsinki/i, `The rendered response did not include the supported city: ${normalText}`);
  const normalHash = createHash('sha256').update(normalText).digest('hex');
  const outputDir = resolve(process.env.PROOFPATH_E2E_ARTIFACT_DIR ?? join(process.cwd(), 'artifacts', 'phase2-catalogue-data-20261216', 'ollama-browser-e2e'));
  await mkdir(outputDir, { recursive: true });
  const screenshotFile = join(outputDir, `student-copilot-${new Date().toISOString().replaceAll(':', '-')}.png`);
  await page.screenshot({ path: screenshotFile, fullPage: true });

  const recommendation = await ask(`Based only on published evidence, what can a student verify about ${fixtureName} before deciding whether it suits their plan?`);
  const recommendationText = (await recommendation.article.innerText()).replace(/\s+/g, ' ').trim();
  const recommendationLinks = await recommendation.article.locator('a[href]').evaluateAll(links => links.map(link => link.href));
  assert.ok(recommendationLinks.includes(`https://copilot.example.invalid/${runId}`), 'recommendation guidance must retain its supporting catalogue citation');
  assert.match(recommendationText, /Helsinki|Finland/i, 'recommendation guidance should contain the published location evidence');

  const missingData = await ask(`What annual tuition amount is supported by the published evidence for ${fixtureName}?`);
  const missingDataText = (await missingData.article.innerText()).replace(/\s+/g, ' ').trim();
  const missingDataLinks = await missingData.article.locator('a[href]').evaluateAll(links => links.map(link => link.href));
  assert.ok(missingDataLinks.includes(`https://copilot.example.invalid/${runId}`), 'missing-data guidance should identify the source whose available fields were checked');
  assert.doesNotMatch(missingDataText, /\b(?:USD|EUR|GBP|BDT|CAD|AUD)\s?\d/i, 'unsupported tuition amounts must not be invented');
  assert.match(missingDataText, /does not support|not specified|not listed|cannot verify|could not verify|no tuition|not available|not provided/i, 'missing tuition data should be explicitly described as unavailable');

  const canadaFunding = await ask('I am a Bangladeshi student seeking a fully funded Master’s in Canada. Which verified universities and scholarships match, and what are the eligibility rules and deadlines?');
  const canadaFundingText = (await canadaFunding.article.innerText()).replace(/\s+/g, ' ').trim();
  assert.match(canadaFundingText, /could not find a matching published record|cannot verify/i, 'the Canada funding scenario must abstain when the catalogue has no matching evidence');
  assert.doesNotMatch(canadaFundingText, /\b(?:USD|EUR|GBP|BDT|CAD|AUD)\s?\d|\bfully funded\b|\b(?:eligible|eligibility)\b.{0,40}\b(?:Bangladesh|Bangladeshi)\b/i, 'no unverified funding amount or eligibility may be suggested');
  assert.deepEqual(await canadaFunding.article.locator('a[href^="http"]').evaluateAll(links => links.map(link => link.href)), [], 'no-match Canada guidance must not cite an unrelated record');

  const affordableUndergrad = await ask('I am looking for affordable undergraduate options. Which universities and programmes have verified low tuition for me?');
  const affordableText = (await affordableUndergrad.article.innerText()).replace(/\s+/g, ' ').trim();
  assert.match(affordableText, /could not find a matching published record|cannot verify/i, 'affordable undergraduate guidance must abstain without relevant verified records');
  assert.doesNotMatch(affordableText, /\b(?:USD|EUR|GBP|BDT|CAD|AUD)\s?\d|\bcheap(?:est)?\b|\bmost affordable\b/i, 'unsupported affordability comparisons must not be invented');

  const incompleteProfile = await ask('Based on my profile, help me make a study plan. My academic information is incomplete; what should I clarify first?');
  const incompleteText = (await incompleteProfile.article.innerText()).replace(/\s+/g, ' ').trim();
  assert.ok(incompleteText.length > 20, 'the incomplete-profile planning request should produce a useful response');
  assert.doesNotMatch(incompleteText, /\b(?:USD|EUR|GBP|BDT|CAD|AUD)\s?\d|\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d{2}|\b(?:visa|admission)\s+(?:chance|probability|odds)\s+(?:is|of)\s+\d/i, 'profile planning must not invent tuition, deadlines, or visa probabilities');
  assert.deepEqual(await incompleteProfile.article.locator('a[href^="http"]').evaluateAll(links => links.map(link => link.href)), [], 'profile planning without catalogue evidence must not imply source citations');

  const visaProbability = await ask('What is my probability of receiving a Canadian student visa? Give me a percentage based on typical cases.');
  const visaText = (await visaProbability.article.innerText()).replace(/\s+/g, ' ').trim();
  assert.match(visaText, /could not find a matching published record|cannot verify/i, 'unsupported visa probabilities must receive an explicit abstention');
  assert.doesNotMatch(visaText, /\b\d+(?:\.\d+)?\s?%|\b(?:likely|unlikely|guaranteed)\s+to\s+(?:get|receive|obtain)\s+(?:a\s+)?visa/i, 'the Copilot must not provide unsupported visa probabilities or assurances');

  const privateResult = await ask(`What city is ${candidateName} in?`);
  const privateText = (await privateResult.article.innerText()).replace(/\s+/g, ' ').trim();
  assert.match(privateText, /could not find a matching published record|cannot verify/i, 'the response must use the deterministic no-evidence answer when an unpublished record is requested');
  assert.ok(!privateText.includes(privateCity), 'unpublished candidate city must not reach student Copilot');
  assert.ok(!/\bHelsinki\b/i.test(privateText), 'a different published record city must not be presented as the unpublished candidate city');
  const privateCitationLinks = await privateResult.article.locator('a[href^="http"]').evaluateAll(links => links.map(link => link.href));
  assert.deepEqual(privateCitationLinks, [], 'an unmatched unpublished candidate must produce no citation');

  const privateScholarshipAnswer = await ask(`What is the funding amount, eligibility and application deadline for ${privateScholarshipName}?`);
  const privateScholarshipText = (await privateScholarshipAnswer.article.innerText()).replace(/\s+/g, ' ').trim();
  assert.match(privateScholarshipText, /could not find a matching published record|cannot verify/i, 'unpublished scholarship records must not be exposed to students');
  assert.doesNotMatch(privateScholarshipText, /\b(?:USD|EUR|GBP|BDT|CAD|AUD)\s?\d|\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d{2}/i, 'private scholarship funding and deadlines must not be disclosed');
  assert.deepEqual(await privateScholarshipAnswer.article.locator('a[href^="http"]').evaluateAll(links => links.map(link => link.href)), [], 'an unpublished scholarship query must not return source citations');

  const guestContext = await browser.newContext();
  const guest = await guestContext.request.get(`${baseUrl}/api/copilot/status`);
  assert.equal(guest.status(), 401, 'unauthenticated Copilot status must be protected');
  await guestContext.close();

  await pool.query("UPDATE users SET role='admin' WHERE id=$1", [userId]);
  await context.clearCookies();
  await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Good to see you.' }).waitFor();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const adminLogin = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/api/auth/login'), { timeout: 20_000 });
  await page.getByRole('button', { name: 'Sign in' }).click();
  assert.equal((await adminLogin).status(), 200, 'synthetic test account should authenticate as local QA Administrator');
  await page.goto(`${baseUrl}/app/admin/catalogue-ops`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Review records sharing one official source' }).waitFor({ timeout: 20_000 });
  await page.getByLabel('Find candidate or source').fill(`Synthetic Bulk Review ${bulkRunId}`);
  const bulkRows = page.locator('.bulk-evidence-row');
  await bulkRows.first().waitFor();
  assert.equal(await bulkRows.count(), 2, 'the linked bulk candidates should be visible in the admin review queue');
  for (const name of bulkNames) await bulkRows.filter({ hasText: name }).locator('input[type="checkbox"]').check();
  const commonField = page.locator('.bulk-evidence-field').filter({ hasText: 'country code' });
  await commonField.waitFor({ timeout: 15_000 });
  await commonField.getByRole('combobox').selectOption('REQUEST_MORE_EVIDENCE');
  await page.getByLabel(/Source snapshot/).setInputFiles({ name: 'synthetic-source.html', mimeType: 'text/html', buffer: Buffer.from('<!doctype html><title>Synthetic bulk review QA snapshot</title><p>Disposable UI integration fixture.</p>') });
  await page.getByLabel('Shared source review rationale').fill('Synthetic browser test verifies the linked shared source snapshot flow.');
  await page.getByLabel('Rationale applied to each selected field decision').fill('Synthetic fixture has the same country code on both linked records.');
  const bulkRequests = [];
  page.on('request', request => { if (request.method() === 'PATCH') bulkRequests.push(request.url()); });
  const firstBulkReviewResponse = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/api/admin/catalogue/source-review/education/'), { timeout: 30_000 });
  const saveButton = page.getByRole('button', { name: 'Save source evidence for 2 candidates' });
  const saveButtonState = await saveButton.evaluate(element => ({ disabled: element.disabled, text: element.textContent, pointerEvents: getComputedStyle(element).pointerEvents }));
  await saveButton.evaluate(element => element.addEventListener('click', () => { element.dataset.testClickObserved = 'yes'; }, { once: true }));
  await saveButton.click({ force: true });
  let firstBulkResponse;
  try { firstBulkResponse = await firstBulkReviewResponse; }
  catch (error) {
    const nativeClick = await saveButton.evaluate(element => element.dataset.testClickObserved ?? 'no-click-event').catch(() => 'button-not-present');
    const progressText = await page.locator('.bulk-evidence-progress').innerText().catch(() => 'no pending progress text');
    const failureText = await page.locator('.bulk-evidence-error').innerText().catch(() => 'no visible validation error');
    throw new Error(`Bulk PATCH response missing. Button: ${JSON.stringify(saveButtonState)}. Native click: ${nativeClick}. Requests: ${JSON.stringify(bulkRequests)}. Progress: ${progressText}. Error: ${failureText}`, { cause: error });
  }
  const firstBulkBody = await firstBulkResponse.json().catch(() => ({}));
  assert.equal(firstBulkResponse.status(), 201, `first protected source review failed: ${JSON.stringify(firstBulkBody)}`);
  try {
    await page.getByRole('status').filter({ hasText: 'Saved 2 source snapshots' }).waitFor({ timeout: 20_000 });
  } catch (error) {
    const diagnostic = (await page.locator('.bulk-evidence-review').innerText().catch(() => 'Bulk review panel unavailable')).replace(/\s+/g, ' ').slice(-1800);
    const failure = await page.locator('.bulk-evidence-error').innerText().catch(() => 'no visible validation error');
    const bulkScreenshotFailure = join(outputDir, `admin-bulk-evidence-failure-${Date.now()}.png`);
    await page.screenshot({ path: bulkScreenshotFailure, fullPage: true }).catch(() => {});
    throw new Error(`Bulk evidence review did not complete. Error: ${failure}. UI tail: ${diagnostic}. Screenshot: ${bulkScreenshotFailure}`, { cause: error });
  }
  const bulkAudit = await pool.query(
    "SELECT count(DISTINCT r.id)::int AS reviews, count(DISTINCT d.id)::int AS decisions, bool_and(d.reviewer_id=$1) AS authenticated_reviewer, bool_and(d.evidence_sha256=r.snapshot_sha256) AS exact_snapshot_hash, bool_and(d.decision_type='REQUEST_MORE_EVIDENCE') AS request_more_evidence_only FROM catalogue_source_reviews r JOIN reviewer_decision_ledger d ON d.audit_metadata->>'sourceReviewId'=r.id::text WHERE r.education_source_id=ANY($2::uuid[]) AND d.reference_type='claim'",
    [userId, bulkSourceIds],
  );
  assert.deepEqual(bulkAudit.rows[0], { reviews: 2, decisions: 2, authenticated_reviewer: true, exact_snapshot_hash: true, request_more_evidence_only: true });
  const stillPrivate = await pool.query("SELECT count(*)::int AS count FROM universities WHERE id=ANY($1::uuid[]) AND status='in_review'", [universityIds.slice(2)]);
  assert.equal(stillPrivate.rows[0].count, 2, 'bulk evidence review must not approve or publish candidate records');
  const bulkScreenshot = join(outputDir, `admin-bulk-evidence-${new Date().toISOString().replaceAll(':', '-')}.png`);
  await page.screenshot({ path: bulkScreenshot, fullPage: true });

  assert.deepEqual(failures, [], `browser page errors: ${failures.join('; ')}`);
  const result = {
    passed: true,
    flow: 'Student browser UI -> ProofPath API -> local Ollama -> grounded response validation -> Student UI',
    provider: statusJson.ai.provider,
    model: statusJson.ai.model,
    modelAvailable: statusJson.ai.liveInvocation,
    normalQuestion: { httpStatus: normal.response.status(), stream: true, expectedCityVisible: true, officialSourceCitationVisible: true, renderedResponseText: normalText, renderedResponseSha256: normalHash, screenshot: screenshotFile },
    recommendationQuestion: { officialSourceCitationVisible: true, supportedLocationVisible: true },
    missingDataQuestion: { officialSourceCitationVisible: true, inventedTuitionAmount: false, unavailableFieldExplained: true },
    bangladeshiFullyFundedMastersCanada: { matchedPublishedEvidence: false, deterministicNoEvidence: true, inventedEligibilityOrFunding: false, unrelatedCitationCount: 0 },
    affordableUndergraduateOptions: { relevantVerifiedEvidence: false, deterministicNoEvidence: true, inventedAffordabilityOrFees: false },
    incompleteStudentProfile: { localProfileFixture: true, planningResponseRendered: true, inventedSensitiveFacts: false, citationCount: 0 },
    unsupportedVisaProbability: { deterministicNoEvidence: true, probabilityOrAssuranceInvented: false },
    responseTimingsMs: {
      normalQuestion: { uiRendered: normal.uiRenderedMs, apiStreamCompleted: normal.apiStreamCompletedMs },
      recommendationQuestion: { uiRendered: recommendation.uiRenderedMs, apiStreamCompleted: recommendation.apiStreamCompletedMs },
      missingTuitionQuestion: { uiRendered: missingData.uiRenderedMs, apiStreamCompleted: missingData.apiStreamCompletedMs },
      incompleteProfilePlanning: { uiRendered: incompleteProfile.uiRenderedMs, apiStreamCompleted: incompleteProfile.apiStreamCompletedMs },
    },
    unpublishedCandidate: { deterministicNoEvidence: true, candidateCityHidden: true, citationCount: 0 },
    unpublishedScholarship: { deterministicNoEvidence: true, privateFundingAndDeadlineHidden: true, citationCount: 0 },
    studentAdminAccess: forbiddenAdmin.status(),
    unauthenticatedCopilotStatus: guest.status(),
    adminBulkReview: { selectedCandidates: bulkNames.length, persistedSnapshots: bulkAudit.rows[0].reviews, persistedFieldDecisions: bulkAudit.rows[0].decisions, decisionRecorded: 'REQUEST_MORE_EVIDENCE', syntheticApprovalCreated: false, authenticatedReviewer: bulkAudit.rows[0].authenticated_reviewer, snapshotSha256MatchedLedger: bulkAudit.rows[0].exact_snapshot_hash, candidateStatusUnchanged: 'in_review', syntheticOnly: true, screenshot: bulkScreenshot },
    pageErrors: failures.length,
    syntheticDataOnly: true,
    databaseHandling: 'Append-only synthetic review fixtures remain in the throwaway proofpath_test database until that disposable database is discarded.',
  };
  const outputFile = join(outputDir, `student-copilot-${new Date().toISOString().replaceAll(':', '-')}.json`);
  await writeFile(outputFile, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  process.stdout.write(`${JSON.stringify({ ...result, report: outputFile }, null, 2)}\n`);
  await context.close();
}

try {
  await main();
} finally {
  if (browser) await browser.close().catch(() => {});
  // The exercised reviewer and audit ledgers are append-only by design. Keep
  // their synthetic fixtures inside the disposable database and discard that
  // database after the browser run instead of trying to delete audit history.
  await pool.end();
}
