import { randomBytes } from 'node:crypto';
import { mkdir, writeFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { chromium, request } from 'playwright';

const base = process.env.ACADEMIC_SHORTLIST_BASE ?? 'http://127.0.0.1:4174';
const databaseUrl = process.env.DATABASE_URL;
const artifactDir = resolve(process.env.ACADEMIC_SHORTLIST_ARTIFACT_DIR ?? 'artifacts/v31/browser-academic-shortlist-20261212');
const outputFile = resolve(artifactDir, 'academic-shortlist-browser-smoke.json');
const parsed = databaseUrl ? new URL(databaseUrl) : null;
if (!parsed || !['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname) || !parsed.pathname.includes('proofpath_test')) {
  throw new Error('Academic shortlist browser QA requires a loopback-only proofpath_test database.');
}
const baseUrl = new URL(base);
if (baseUrl.protocol !== 'http:' || baseUrl.hostname !== '127.0.0.1' || !baseUrl.port) throw new Error('Academic shortlist browser QA may only use a local loopback HTTP app.');
try { await access(artifactDir); throw new Error(`Refusing to overwrite existing browser evidence at ${artifactDir}.`); }
catch (error) { if (error instanceof Error && error.message.startsWith('Refusing')) throw error; }
await mkdir(artifactDir, { recursive: true });

const pool = new Pool({ connectionString: databaseUrl, max: 2 });
const browser = await chromium.launch({ headless: true });
const fixtures = { userId: '', email: '', universityId: '', programId: '', scholarshipId: '' };
const summary = { schema: 'proofpath.student-catalogue-comparison-browser-smoke.v1', syntheticOnly: true, base, checks: [], status: 'FAIL' };

async function registerStudent() {
  const suffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
  fixtures.email = `academic-shortlist-${suffix}@proofpath.invalid`;
  const api = await request.newContext({ baseURL: base });
  const csrfResponse = await api.get('/api/auth/csrf');
  if (!csrfResponse.ok()) throw new Error(`CSRF initialization failed (${csrfResponse.status()}).`);
  const csrfToken = (await csrfResponse.json()).csrfToken;
  const password = `Local-QA-${randomBytes(18).toString('base64url')}-71!`;
  const created = await api.post('/api/auth/register', { headers: { 'x-csrf-token': csrfToken }, data: { email: fixtures.email, password, termsAccepted: true } });
  if (created.status() !== 201) throw new Error(`Synthetic student registration failed (${created.status()}).`);
  fixtures.userId = String((await created.json()).user.id);
  const identity = await api.get('/api/auth/me');
  const role = (await identity.json())?.user?.role;
  if (!identity.ok() || role !== 'student') throw new Error('Synthetic browser session did not authenticate as a Student.');
  return { api, storageState: await api.storageState() };
}

async function createPublishedFixtures() {
  const suffix = `${Date.now()}-${randomBytes(3).toString('hex')}`;
  const universityName = `Synthetic Shortlist University ${suffix}`;
  const university = await pool.query(
    "INSERT INTO universities(official_name,country_code,city,institution_type,status,verification_status) VALUES($1,'FI','Helsinki','synthetic QA fixture','in_review','unverified') RETURNING id",
    [universityName],
  );
  fixtures.universityId = String(university.rows[0].id);
  const universitySource = await pool.query(
    "INSERT INTO university_sources(university_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic local browser fixture','official','officially_verified',now(),'permitted') RETURNING id",
    [fixtures.universityId, `https://example.invalid/${suffix}/university`],
  );
  for (const [field, value] of [['official_name', universityName], ['country_code', 'FI'], ['recognition_status', 'Synthetic test fixture only']]) {
    await pool.query("INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [fixtures.universityId, universitySource.rows[0].id, field, value]);
  }
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [fixtures.universityId]);

  const programTitle = `Synthetic Shortlist Bachelor ${suffix}`;
  const program = await pool.query(
    "INSERT INTO academic_programs(university_id,official_title,degree_level,subject,entry_year,application_url,status,verification_status) VALUES($1,$2,'Bachelor','Synthetic browser subject',2028,'https://example.invalid/apply','in_review','unverified') RETURNING id",
    [fixtures.universityId, programTitle],
  );
  fixtures.programId = String(program.rows[0].id);
  const programSource = await pool.query(
    "INSERT INTO university_sources(program_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic local programme fixture','official','officially_verified',now(),'permitted') RETURNING id",
    [fixtures.programId, `https://example.invalid/${suffix}/program`],
  );
  for (const [field, value] of [['official_title', programTitle], ['degree_level', 'Bachelor'], ['requirements', 'Synthetic test fixture requirement'], ['application_url', 'https://example.invalid/apply'], ['applicant_country_eligibility', 'Synthetic fixture only']]) {
    await pool.query("INSERT INTO education_field_evidence(program_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2028,'officially_verified',now())", [fixtures.programId, programSource.rows[0].id, field, value]);
  }
  await pool.query("UPDATE academic_programs SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [fixtures.programId]);
  const scholarshipTitle = `Synthetic Shortlist Scholarship ${suffix}`;
  const scholarship = await pool.query(
    "INSERT INTO scholarships(title,organization,country_code,degree_level,subject,summary,funding_coverage,deadline,application_url,entry_year,status,verification_status) VALUES($1,'Synthetic local QA provider','FI','Bachelor','Synthetic browser subject','Synthetic comparison fixture only.','Synthetic QA funding coverage','2099-12-31','https://example.invalid/award',2099,'in_review','unverified') RETURNING id",
    [scholarshipTitle],
  );
  fixtures.scholarshipId = String(scholarship.rows[0].id);
  const scholarshipSource = await pool.query(
    "INSERT INTO scholarship_sources(scholarship_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic local scholarship fixture','Synthetic QA provider','official','officially_verified',now(),'permitted') RETURNING id",
    [fixtures.scholarshipId, `https://example.invalid/${suffix}/scholarship`],
  );
  for (const [field, value] of [['title', scholarshipTitle], ['country_code', 'FI'], ['degree_level', 'Bachelor'], ['funding', 'Synthetic QA funding coverage'], ['application_url', 'https://example.invalid/award'], ['deadline', '2099-12-31'], ['applicant_country_eligibility', 'Synthetic QA fixture only']]) {
    await pool.query("INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2099,'officially_verified',now())", [fixtures.scholarshipId, scholarshipSource.rows[0].id, field, value]);
  }
  await pool.query("UPDATE scholarships SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [fixtures.scholarshipId]);
  return { universityName, programTitle, scholarshipTitle };
}

async function checkResponsive(page, route) {
  const measurements = [];
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.locator('.explorer-card').first().waitFor({ state: 'visible', timeout: 10000 });
    const size = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    measurements.push({ ...size, noHorizontalOverflow: size.scrollWidth <= size.width });
  }
  const pass = measurements.every((size) => size.noHorizontalOverflow);
  summary.checks.push({ name: `responsive ${route}`, measurements, pass });
  if (!pass) throw new Error(`Horizontal overflow in ${route}: ${JSON.stringify(measurements)}`);
}

try {
  const identity = await pool.query('SELECT current_database() AS db, count(*)::int AS migrations FROM schema_migrations');
  if (identity.rows[0].db !== parsed.pathname.slice(1) || identity.rows[0].migrations < 41) throw new Error('Database must be the isolated shortlist test database with migration 0041 applied.');
  const { api, storageState } = await registerStudent();
  const labels = await createPublishedFixtures();
  const catalogueApi=await api.get('/api/education/universities?q='+encodeURIComponent(labels.universityName));
  const cataloguePayload=await catalogueApi.json();
  if(!catalogueApi.ok()||!cataloguePayload.universities?.some(row=>row.id===fixtures.universityId))throw new Error(`Published university did not appear in the authenticated directory API (${catalogueApi.status()}): ${JSON.stringify(cataloguePayload)}`);
  const context = await browser.newContext({ storageState, viewport: { width: 390, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${base}/app/universities`, { waitUntil: 'domcontentloaded' });
  await page.locator('.account-row small').waitFor({ state: 'visible', timeout: 8000 });
  const universityCard = page.locator('.explorer-card').filter({ hasText: labels.universityName });
  await universityCard.waitFor({ state: 'visible', timeout: 10000 });
  await universityCard.getByRole('button', { name: 'Save', exact: true }).click();
  await universityCard.getByRole('button', { name: 'Saved', exact: true }).waitFor({ state: 'visible', timeout: 8000 });
  await universityCard.getByRole('button', { name: 'Compare', exact: true }).click();
  await universityCard.getByRole('button', { name: 'In compare', exact: true }).waitFor({ state: 'visible', timeout: 8000 });
  await page.goto(`${base}/app/universities/${fixtures.universityId}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: labels.universityName, exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  await page.getByRole('link', { name: labels.programTitle }).waitFor({ state: 'visible', timeout: 10000 });
  summary.checks.push({ name: 'university detail renders its published programme relationship', pass: true });
  const savedUniversities = await api.get('/api/education/shortlist');
  const universityPersisted = (await savedUniversities.json()).universities.includes(fixtures.universityId);
  if (!universityPersisted) throw new Error('University save was not persisted to the authenticated account.');
  await page.goto(`${base}/app/universities`, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await universityCard.getByRole('button', { name: 'Saved', exact: true }).waitFor({ state: 'visible', timeout: 8000 });
  await page.goto(`${base}/app/universities`, { waitUntil: 'domcontentloaded' });
  const universityFilter = page.getByRole('checkbox', { name: /Show saved universities only/ });
  if (await universityFilter.isChecked()) throw new Error('University saved-only filter unexpectedly started enabled.');
  await universityFilter.click();
  await page.waitForTimeout(300);
  const universityFilterState = { checked: await universityFilter.isChecked(), url: page.url() };
  if (!universityFilterState.checked || !universityFilterState.url.includes('saved=true')) throw new Error(`University saved-only filter did not activate: ${JSON.stringify(universityFilterState)}`);
  await page.locator('.explorer-card').filter({ hasText: labels.universityName }).waitFor({ state: 'visible', timeout: 8000 });
  summary.checks.push({ name: 'university save and comparison persist across reload and saved-only filtering', persisted: universityPersisted, pass: true });

  await page.goto(`${base}/app/programs`, { waitUntil: 'domcontentloaded' });
  const programCard = page.locator('.explorer-card').filter({ hasText: labels.programTitle });
  await programCard.waitFor({ state: 'visible', timeout: 10000 });
  await programCard.getByRole('button', { name: 'Save', exact: true }).click();
  await programCard.getByRole('button', { name: 'Saved', exact: true }).waitFor({ state: 'visible', timeout: 8000 });
  await programCard.getByRole('button', { name: 'Compare', exact: true }).click();
  await programCard.getByRole('button', { name: 'In compare', exact: true }).waitFor({ state: 'visible', timeout: 8000 });
  await page.goto(`${base}/app/programs/${fixtures.programId}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: labels.programTitle, exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  await page.getByRole('link', { name: labels.universityName }).waitFor({ state: 'visible', timeout: 10000 });
  summary.checks.push({ name: 'programme detail resolves its published university relationship', pass: true });
  const savedPrograms = await api.get('/api/education/shortlist');
  const programPersisted = (await savedPrograms.json()).programs.includes(fixtures.programId);
  if (!programPersisted) throw new Error('Programme save was not persisted to the authenticated account.');
  await page.goto(`${base}/app/programs`, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await programCard.getByRole('button', { name: 'Saved', exact: true }).waitFor({ state: 'visible', timeout: 8000 });
  await page.goto(`${base}/app/programs`, { waitUntil: 'domcontentloaded' });
  const programFilter = page.getByRole('checkbox', { name: /Show saved programmes only/ });
  if (await programFilter.isChecked()) throw new Error('Programme saved-only filter unexpectedly started enabled.');
  await programFilter.click();
  await page.waitForTimeout(300);
  const programFilterState = { checked: await programFilter.isChecked(), url: page.url() };
  if (!programFilterState.checked || !programFilterState.url.includes('saved=true')) throw new Error(`Programme saved-only filter did not activate: ${JSON.stringify(programFilterState)}`);
  await programCard.waitFor({ state: 'visible', timeout: 8000 });
  summary.checks.push({ name: 'programme save and comparison persist across reload and saved-only filtering', persisted: programPersisted, pass: true });

  await page.goto(`${base}/app/scholarships`, { waitUntil: 'domcontentloaded' });
  const scholarshipCard = page.locator('.explorer-card').filter({ hasText: labels.scholarshipTitle });
  await scholarshipCard.waitFor({ state: 'visible', timeout: 10000 });
  await scholarshipCard.getByRole('button', { name: 'Compare award', exact: true }).click();
  await scholarshipCard.getByRole('button', { name: 'Selected to compare', exact: true }).waitFor({ state: 'visible', timeout: 8000 });
  await page.goto(`${base}/app/scholarships/${fixtures.scholarshipId}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: labels.scholarshipTitle, exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  summary.checks.push({ name: 'scholarship detail renders published synthetic award', pass: true });
  const comparisons = await api.get('/api/education/comparison');
  const comparisonInventory = await comparisons.json();
  const comparisonMatches = { university: comparisonInventory.universities.some((row) => row.id === fixtures.universityId), programme: comparisonInventory.programs.some((row) => row.id === fixtures.programId), scholarship: comparisonInventory.scholarships.some((row) => row.id === fixtures.scholarshipId) };
  if (Object.values(comparisonMatches).some((matched) => !matched)) throw new Error(`Catalogue comparison selections did not persist: ${JSON.stringify({ comparisonMatches, selected: { university: fixtures.universityId, program: fixtures.programId, scholarship: fixtures.scholarshipId }, returned: comparisonInventory })}`);
  await page.goto(`${base}/app/compare?type=scholarships`, { waitUntil: 'domcontentloaded' });
  const scholarshipColumn = page.getByRole('link', { name: labels.scholarshipTitle });
  await scholarshipColumn.waitFor({ state: 'visible', timeout: 10000 });
  summary.checks.push({ name: 'scholarship comparison selection persists and renders published record details', pass: true });
  const comparisonViewports = [];
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/app/compare?type=scholarships`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Compare scholarships.' }).waitFor({ state: 'visible', timeout: 10000 });
    const size = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    comparisonViewports.push({ ...size, noHorizontalOverflow: size.scrollWidth <= size.width });
  }
  const comparisonResponsive = comparisonViewports.every((size) => size.noHorizontalOverflow);
  summary.checks.push({ name: 'responsive scholarship comparison', measurements: comparisonViewports, pass: comparisonResponsive });
  if (!comparisonResponsive) throw new Error(`Horizontal overflow in comparison view: ${JSON.stringify(comparisonViewports)}`);
  await page.screenshot({ path: resolve(artifactDir, 'student-scholarship-comparison-390.png'), fullPage: true });
  await page.screenshot({ path: resolve(artifactDir, 'student-program-shortlist-390.png'), fullPage: true });
  await checkResponsive(page, '/app/programs');
  await checkResponsive(page, '/app/universities');
  const verified = await api.get('/api/education/shortlist');
  const inventory = await verified.json();
  summary.accountInventory = { savedUniversities: inventory.universities.length, savedProgrammes: inventory.programs.length, expectedUniversities: 1, expectedProgrammes: 1 };
  if (inventory.universities.length !== 1 || inventory.programs.length !== 1) throw new Error(`Unexpected isolated shortlist totals: ${JSON.stringify(summary.accountInventory)}`);
  summary.accountInventory.comparisons = { universities: comparisonInventory.universities.length, programmes: comparisonInventory.programs.length, scholarships: comparisonInventory.scholarships.length };
  if (comparisonInventory.universities.length !== 1 || comparisonInventory.programs.length !== 1 || comparisonInventory.scholarships.length !== 1) throw new Error(`Unexpected isolated comparison totals: ${JSON.stringify(summary.accountInventory.comparisons)}`);
  await api.dispose();
  await context.close();
  summary.status = 'PASS';
} finally {
  await browser.close();
  if (fixtures.userId) await pool.query('DELETE FROM users WHERE id=$1', [fixtures.userId]);
  if (fixtures.universityId) await pool.query('DELETE FROM universities WHERE id=$1', [fixtures.universityId]);
  if (fixtures.scholarshipId) await pool.query('DELETE FROM scholarships WHERE id=$1', [fixtures.scholarshipId]);
  await pool.end();
}

await writeFile(outputFile, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ status: summary.status, checks: summary.checks.length, inventory: summary.accountInventory, artifact: outputFile }, null, 2));
if (summary.status !== 'PASS') process.exitCode = 1;
