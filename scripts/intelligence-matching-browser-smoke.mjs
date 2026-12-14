import { randomBytes } from 'node:crypto';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import AxeBuilder from '@axe-core/playwright';
import { chromium, request } from 'playwright';

const base = process.env.INTELLIGENCE_MATCHING_BASE ?? 'http://127.0.0.1:4174';
const databaseUrl = process.env.DATABASE_URL;
const artifactDir = resolve(process.env.INTELLIGENCE_MATCHING_ARTIFACT_DIR ?? 'artifacts/v32/browser-intelligence-matching-20261213-a');
const parsed = databaseUrl ? new URL(databaseUrl) : null;
if (!parsed || !['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname) || !parsed.pathname.includes('proofpath_test')) throw new Error('Intelligence browser QA requires a loopback-only proofpath_test database.');
const origin = new URL(base);
if (origin.protocol !== 'http:' || !['127.0.0.1', 'localhost', '::1'].includes(origin.hostname) || !origin.port) throw new Error('Intelligence browser QA may only use a local loopback HTTP app.');
try { await access(artifactDir); throw new Error(`Refusing to overwrite existing browser evidence at ${artifactDir}.`); }
catch (error) { if (error instanceof Error && error.message.startsWith('Refusing')) throw error; }
await mkdir(artifactDir, { recursive: true });

const pool = new Pool({ connectionString: databaseUrl, max: 2 });
const browser = await chromium.launch({ headless: true });
const fixtures = { userId: '', universityId: '', programId: '', sourceId: '', scholarshipId: '', scholarshipSourceId: '', email: '' };
const summary = { schema: 'proofpath.student-intelligence-matching-browser-smoke.v1', syntheticLocalFixturesOnly: true, base, checks: [], viewportResults: [], status: 'FAIL' };
let api;

try {
  const state = await pool.query('SELECT current_database() AS name,count(*)::int AS migrations FROM schema_migrations');
  if (state.rows[0].name !== parsed.pathname.slice(1) || state.rows[0].migrations < 43) throw new Error('Expected the isolated application test database with all current migrations.');
  const suffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
  fixtures.email = `intelligence-browser-${suffix}@proofpath.invalid`;
  api = await request.newContext({ baseURL: base });
  const csrf = await api.get('/api/auth/csrf');
  if (!csrf.ok()) throw new Error(`Student registration CSRF initialization failed (${csrf.status()}).`);
  const token = (await csrf.json()).csrfToken;
  const registered = await api.post('/api/auth/register', { headers: { 'x-csrf-token': token }, data: { email: fixtures.email, password: `Local-QA-${randomBytes(18).toString('base64url')}-71!`, termsAccepted: true } });
  if (registered.status() !== 201) throw new Error(`Synthetic local Student registration failed (${registered.status()}).`);
  const student = (await registered.json()).user;
  fixtures.userId = String(student.id);
  await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [fixtures.userId]);
  const identity = await api.get('/api/auth/me');
  if (!identity.ok() || (await identity.json()).user?.role !== 'student') throw new Error('Intelligence browser session is not authenticated as a Student.');

  const university = await pool.query("INSERT INTO universities(official_name,country_code,city,institution_type,website_url,status,verification_status,created_by) VALUES($1,'FI','Helsinki','synthetic local browser fixture','https://example.invalid','in_review','unverified',$2) RETURNING id", [`Synthetic Local Intelligence ${suffix}`, fixtures.userId]);
  fixtures.universityId = String(university.rows[0].id);
  const universitySource = await pool.query("INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic local browser evidence','Synthetic test fixture','official','officially_verified',now(),'permitted') RETURNING id", [fixtures.universityId, `https://example.invalid/${suffix}/university`]);
  for (const [field, value] of [['official_name', `Synthetic Local Intelligence ${suffix}`], ['country_code', 'FI'], ['recognition_status', 'Synthetic browser test fixture']]) await pool.query("INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [fixtures.universityId, universitySource.rows[0].id, field, value]);
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [fixtures.universityId]);

  const program = await pool.query("INSERT INTO academic_programs(university_id,official_title,degree_level,subject,application_url,status,verification_status,created_by) VALUES($1,$2,'Bachelor','Computer Science',$3,'in_review','unverified',$4) RETURNING id", [fixtures.universityId, `Synthetic Local Computer Science ${suffix}`, `https://example.invalid/${suffix}/apply`, fixtures.userId]);
  fixtures.programId = String(program.rows[0].id);
  const source = await pool.query("INSERT INTO university_sources(program_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic local programme requirements','Synthetic test fixture','official','officially_verified',now(),'permitted') RETURNING id", [fixtures.programId, `https://example.invalid/${suffix}/programme`]);
  fixtures.sourceId = String(source.rows[0].id);
  for (const [field, value] of [['official_title', `Synthetic Local Computer Science ${suffix}`], ['degree_level', 'Bachelor'], ['requirements', 'IELTS 6.5'], ['applicant_country_eligibility', 'Synthetic local fixture'], ['application_url', `https://example.invalid/${suffix}/apply`]]) await pool.query("INSERT INTO education_field_evidence(program_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [fixtures.programId, fixtures.sourceId, field, value]);
  await pool.query("INSERT INTO intelligence_source_snapshots(education_source_id,snapshot_sha256,change_summary) VALUES($1,$2,'Synthetic browser test hash')", [fixtures.sourceId, 'd'.repeat(64)]);
  await pool.query("INSERT INTO admission_requirements(program_id,source_id,requirement_type,label,value_number,unit,entry_year,verification_status) VALUES($1,$2,'required','IELTS 6.5',6.5,'band',2027,'officially_verified')", [fixtures.programId, fixtures.sourceId]);
  await pool.query("UPDATE academic_programs SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [fixtures.programId]);
  await pool.query("INSERT INTO pathfinder_preferences(user_id,degree_level,subject,preferred_countries,entry_year,english_test,english_score,current_step) VALUES($1,'Bachelor','Computer Science',$2::jsonb,NULL,'IELTS','6.0','matches')", [fixtures.userId, JSON.stringify(['FI'])]);

  const scholarshipTitle = `Synthetic Local Finland Award ${suffix}`;
  const scholarship = await pool.query("INSERT INTO scholarships(title,organization,country_code,degree_level,subject,funding_coverage,deadline,application_url,entry_year,status,verification_status,created_by) VALUES($1,'Synthetic local test provider','GB','Bachelor','Computer Science','Synthetic browser fixture','2027-09-30','https://example.invalid/award',2027,'in_review','unverified',$2) RETURNING id", [scholarshipTitle, fixtures.userId]);
  fixtures.scholarshipId = String(scholarship.rows[0].id);
  const scholarshipSource = await pool.query("INSERT INTO scholarship_sources(scholarship_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic local scholarship eligibility policy','Synthetic local test publisher','official','officially_verified',now(),'permitted') RETURNING id", [fixtures.scholarshipId, `https://example.invalid/${suffix}/award-eligibility`]);
  fixtures.scholarshipSourceId = String(scholarshipSource.rows[0].id);
  for (const [field, value] of [['title', scholarshipTitle], ['country_code', 'GB'], ['degree_level', 'Bachelor'], ['funding', 'Synthetic browser fixture'], ['applicant_country_eligibility', 'Synthetic fixture country rule'], ['application_url', `https://example.invalid/${suffix}/award`], ['deadline', '2027-09-30']]) await pool.query("INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2027,'officially_verified',now())", [fixtures.scholarshipId, fixtures.scholarshipSourceId, field, value]);
  await pool.query("INSERT INTO intelligence_source_snapshots(scholarship_source_id,snapshot_sha256,change_summary) VALUES($1,$2,'Synthetic local scholarship snapshot')", [fixtures.scholarshipSourceId, 'c'.repeat(64)]);
  const track = await pool.query("INSERT INTO scholarship_tracks(scholarship_id,track_name,degree_level,provider_category,award_basis,destination_scope,source_id,source_checked_at) VALUES($1,'Synthetic local undergraduate track','undergraduate','government','merit','selected',$2,now()) RETURNING id", [fixtures.scholarshipId, fixtures.scholarshipSourceId]);
  const countryRule = await pool.query("INSERT INTO catalogue_eligibility_rules(scholarship_track_id,rule_type,operator,value_state,value_json,value_text,source_family,scholarship_source_id,verification_status,checked_at,academic_year) VALUES($1,'citizenship','one_of','known','{\"countries\":[\"FI\"]}'::jsonb,'Synthetic fixture country rule','scholarship',$2,'officially_verified',now(),'2027') RETURNING id", [track.rows[0].id, fixtures.scholarshipSourceId]);
  await pool.query("INSERT INTO catalogue_eligibility_countries(rule_id,country_code,treatment) VALUES($1,'FI','included')", [countryRule.rows[0].id]);
  await pool.query("UPDATE student_profiles SET nationality_code='FI' WHERE user_id=$1", [fixtures.userId]);
  await pool.query("UPDATE scholarships SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [fixtures.scholarshipId]);

  const sessionState = await api.storageState();
  const pageContext = await browser.newContext({ storageState: sessionState, viewport: { width: 390, height: 900 } });
  const page = await pageContext.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const browserIdentityResponse = await pageContext.request.get(`${base}/api/auth/me`);
  const browserIdentityPayload = browserIdentityResponse.ok() ? await browserIdentityResponse.json() : null;
  const intelligenceResponse = await page.goto(`${base}/app/intelligence`, { waitUntil: 'domcontentloaded' });
  try {
    await page.getByRole('heading', { name: 'Your grounded recommendations' }).waitFor({ state: 'visible', timeout: 15000 });
  } catch (error) {
    const state = await page.evaluate(() => ({ path: location.pathname, title: document.title, heading: document.querySelector('h1')?.textContent?.trim() ?? '', hasAccountBadge: Boolean(document.querySelector('.account-row small')) }));
    throw new Error(`Intelligence page did not render its expected heading (HTTP ${intelligenceResponse?.status() ?? 'unknown'}, browserAuth=${browserIdentityResponse.status()}/${browserIdentityPayload?.user?.role ?? 'none'}, cookieNames=${JSON.stringify(sessionState.cookies.map(cookie => cookie.name))}, ${JSON.stringify(state)}, pageErrors=${JSON.stringify(pageErrors)}): ${error instanceof Error ? error.message : String(error)}`);
  }
  const card = page.locator('.match-card').filter({ hasText: `Synthetic Local Computer Science ${suffix}` });
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await card.getByText('Eligibility not assessed', { exact: true }).count())) throw new Error('The match card presented a result as an eligibility decision.');
  if (!(await card.getByText('3 of 3', { exact: false }).count())) throw new Error('The match card did not explain the supplied preference comparison.');
  if (!(await card.getByText('Potential requirement gaps', { exact: true }).count())) throw new Error('The IELTS threshold comparison was not shown as a potential requirement gap.');
  if ((await card.getByText(/100\/100 fit|eligible/i).count()) > 0) throw new Error('The match card displayed a misleading fit score or eligibility assertion.');
  await card.getByText('Comparison details and source evidence', { exact: true }).click();
  if (await card.getByRole('link', { name: 'Synthetic local programme requirements' }).count() !== 2) throw new Error('Both the programme source and requirement-specific citation were not shown.');
  const evidence = await card.innerText();
  if (!evidence.includes(fixtures.sourceId) || !evidence.includes('d'.repeat(64)) || !evidence.includes('IELTS 6.5')) throw new Error('The match card omitted its exact source reference, requirement or source hash.');

  await page.goto(`${base}/app/pathfinder/matcher`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Build a clearer study path' }).waitFor({ state: 'visible', timeout: 15000 });
  const pathfinderCard = page.locator('.pathfinder-match').filter({ hasText: `Synthetic Local Computer Science ${suffix}` });
  await pathfinderCard.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await pathfinderCard.getByText('Potential requirement gaps', { exact: true }).count())) throw new Error('Pathfinder did not distinguish a sourced score gap from an admission decision.');
  await pathfinderCard.getByText('Comparison details and source evidence', { exact: true }).click();
  if (await pathfinderCard.getByRole('link', { name: 'Synthetic local programme requirements' }).count() !== 2) throw new Error(`Pathfinder did not show the programme and requirement-specific source links (${JSON.stringify(await pathfinderCard.getByRole('link').allTextContents())}).`);
  const pathfinderEvidence = await pathfinderCard.innerText();
  if (!pathfinderEvidence.includes(fixtures.sourceId) || !pathfinderEvidence.includes('d'.repeat(64)) || !pathfinderEvidence.includes('IELTS 6.5')) throw new Error('Pathfinder omitted the exact cited requirement source or its hash.');
  await pool.query("UPDATE university_sources SET freshness_status='official_source_not_recent' WHERE id=$1", [fixtures.sourceId]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await pathfinderCard.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await pathfinderCard.getByText('Opportunity source needs confirmation', { exact: true }).count()) || !(await pathfinderCard.getByText('unknown', { exact: true }).count())) throw new Error('Pathfinder treated a stale source as a current requirement match.');
  await pathfinderCard.getByText('Comparison details and source evidence', { exact: true }).click();
  if (!(await pathfinderCard.getByRole('link', { name: 'Synthetic local programme requirements' }).count())) throw new Error('Pathfinder removed the citation after marking its source stale.');
  const pathfinderSizes = [];
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    pathfinderSizes.push({ ...dimensions, noHorizontalOverflow: dimensions.scrollWidth <= dimensions.width });
  }
  if (pathfinderSizes.some(size => !size.noHorizontalOverflow)) throw new Error(`Pathfinder view overflows at a tested viewport: ${JSON.stringify(pathfinderSizes)}`);
  const pathfinderAccessibility = [];
  for (const theme of ['light', 'dark']) {
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    await page.waitForTimeout(250);
    await page.setViewportSize({ width: 390, height: 900 });
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    pathfinderAccessibility.push({ theme, violations: accessibility.violations.length });
    if (accessibility.violations.length) throw new Error(`${theme} Pathfinder accessibility violations: ${JSON.stringify(accessibility.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, html: node.html, summary: node.failureSummary })) })))}`);
    await page.screenshot({ path: resolve(artifactDir, `student-pathfinder-${theme}-390.png`) });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: resolve(artifactDir, 'student-pathfinder-dark-1280.png'), fullPage: true });

  await page.goto(`${base}/app/scholarship-matches`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Funding to research.' }).waitFor({ state: 'visible', timeout: 15000 });
  const scholarshipCard = page.locator('.match-card').filter({ hasText: scholarshipTitle });
  await scholarshipCard.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await scholarshipCard.getByText('Country rule match', { exact: true }).count())) throw new Error('The scholarship matcher did not apply the current award-year country rule.');
  if (!(await scholarshipCard.getByRole('link', { name: 'Synthetic local scholarship eligibility policy' }).count())) throw new Error('The scholarship match omitted the official country-rule citation.');
  const scholarshipEvidence = await scholarshipCard.innerText();
  if (!scholarshipEvidence.includes(fixtures.scholarshipSourceId) || !scholarshipEvidence.includes('c'.repeat(64))) throw new Error('The scholarship match omitted its exact source reference or captured hash.');
  await page.screenshot({ path: resolve(artifactDir, 'student-scholarship-matching-current-evidence-390.png'), fullPage: true });
  await pool.query("UPDATE scholarship_sources SET freshness_status='official_source_not_recent' WHERE id=$1", [fixtures.scholarshipSourceId]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await scholarshipCard.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await scholarshipCard.getByText('Country eligibility unknown', { exact: true }).count())) throw new Error('The scholarship matcher still made a country-rule conclusion after its source became stale.');
  if (await scholarshipCard.getByRole('link', { name: 'Synthetic local scholarship eligibility policy' }).count()) throw new Error('The scholarship matcher showed a stale country-rule citation as current evidence.');
  const scholarshipSizes = [];
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    scholarshipSizes.push({ ...dimensions, noHorizontalOverflow: dimensions.scrollWidth <= dimensions.width });
  }
  if (scholarshipSizes.some(size => !size.noHorizontalOverflow)) throw new Error(`Scholarship matching overflows at a tested viewport: ${JSON.stringify(scholarshipSizes)}`);
  const scholarshipAccessibility = [];
  for (const theme of ['light', 'dark']) {
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    await page.waitForTimeout(250);
    await page.setViewportSize({ width: 390, height: 900 });
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    scholarshipAccessibility.push({ theme, violations: accessibility.violations.length });
    if (accessibility.violations.length) throw new Error(`${theme} scholarship matching accessibility violations: ${JSON.stringify(accessibility.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, html: node.html, summary: node.failureSummary })) })))}`);
    await page.screenshot({ path: resolve(artifactDir, `student-scholarship-matching-${theme}-390.png`) });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: resolve(artifactDir, 'student-scholarship-matching-dark-1280.png'), fullPage: true });

  await page.goto(`${base}/app/intelligence`, { waitUntil: 'domcontentloaded' });
  await card.waitFor({ state: 'visible', timeout: 15000 });
  const sizes = [];
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    sizes.push({ ...dimensions, noHorizontalOverflow: dimensions.scrollWidth <= dimensions.width });
  }
  if (sizes.some(size => !size.noHorizontalOverflow)) throw new Error(`Intelligence view overflows at a tested viewport: ${JSON.stringify(sizes)}`);
  const accessibilityResults = [];
  for (const theme of ['light', 'dark']) {
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    await page.waitForTimeout(250);
    await page.setViewportSize({ width: 390, height: 900 });
    const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    accessibilityResults.push({ theme, violations: accessibility.violations.length });
    if (accessibility.violations.length) throw new Error(`${theme} student intelligence accessibility violations: ${JSON.stringify(accessibility.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, html: node.html, summary: node.failureSummary })) })))}`);
    await page.screenshot({ path: resolve(artifactDir, `student-intelligence-${theme}-390.png`) });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: resolve(artifactDir, 'student-intelligence-dark-1280.png'), fullPage: true });
  if (pageErrors.length) throw new Error(`Student intelligence browser runtime errors: ${JSON.stringify(pageErrors)}`);
  summary.viewportResults = sizes;
  summary.checks.push({ name: 'student sees preference fit separately from eligibility', pass: true });
  summary.checks.push({ name: 'requirement gaps include source reference, official URL and SHA-256', pass: true });
  summary.checks.push({ name: 'Pathfinder shows requirement-specific evidence and marks stale sources unknown while retaining citations', pass: true });
  summary.checks.push({ name: 'responsive Pathfinder layouts at 360, 390, 768, 1024, 1280 and 1440 px', pass: true });
  summary.checks.push({ name: 'Pathfinder passes Axe WCAG 2.1 AA tagged rules in light and dark themes', results: pathfinderAccessibility, pass: true });
  summary.checks.push({ name: 'scholarship country matches show current official source references and captured hashes', pass: true });
  summary.checks.push({ name: 'scholarship source staleness removes the match conclusion and current citation', pass: true });
  summary.checks.push({ name: 'responsive scholarship matching at 360, 390, 768, 1024, 1280 and 1440 px', pass: true });
  summary.checks.push({ name: 'scholarship matching passes Axe WCAG 2.1 AA tagged rules in light and dark themes', results: scholarshipAccessibility, pass: true });
  summary.checks.push({ name: 'responsive 360, 390, 768, 1024, 1280 and 1440 px layouts', pass: true });
  summary.checks.push({ name: 'student intelligence view passes Axe WCAG 2.1 AA tagged rules in light and dark themes', results: accessibilityResults, pass: true });
  summary.status = 'PASS';
  await pageContext.close();
} finally {
  await browser.close();
  if (api) await api.dispose();
  if (fixtures.scholarshipId) await pool.query('DELETE FROM scholarships WHERE id=$1', [fixtures.scholarshipId]);
  if (fixtures.userId) await pool.query('DELETE FROM users WHERE id=$1', [fixtures.userId]);
  if (fixtures.universityId) await pool.query('DELETE FROM universities WHERE id=$1', [fixtures.universityId]);
  await pool.end();
}
await writeFile(resolve(artifactDir, 'intelligence-matching-browser-smoke.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ status: summary.status, checks: summary.checks.length, viewports: summary.viewportResults, artifact: artifactDir }, null, 2));
if (summary.status !== 'PASS') process.exitCode = 1;
