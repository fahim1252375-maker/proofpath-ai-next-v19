import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const base = process.env.FINAL_RELEASE_BASE ?? 'http://127.0.0.1:4180';
const outputDir = process.env.FINAL_RELEASE_ARTIFACT_DIR ?? 'artifacts/v39/browser-20261214-a';
const databaseUrl = process.env.DATABASE_URL;
const parsedDatabase = databaseUrl ? new URL(databaseUrl) : null;
if (!parsedDatabase || !['127.0.0.1', 'localhost', '::1'].includes(parsedDatabase.hostname) || !parsedDatabase.pathname.includes('proofpath_test')) {
  throw new Error('Browser QA requires a loopback-only DATABASE_URL whose database name contains proofpath_test.');
}
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(new URL(base).origin)) {
  throw new Error('Browser QA may only access the local loopback application.');
}

const widths = [360, 390, 768, 1024, 1280, 1440, 1920];
const publicRoutes = ['/','/login','/register','/forgot-password','/reset-password','/verify-email','/resources','/docs','/docs/ai','/docs/data','/docs/mcp','/docs/prompts','/privacy','/terms','/data-retention','/refunds','/universities','/programs','/scholarships','/opportunities','/product','/how-it-works','/for-students','/for-universities','/for-consultants','/pricing','/trust','/about','/benchmark','/faq','/ai-architecture','/book-demo'];
const studentRoutes = ['/app','/app/atlas','/app/universities','/app/programs','/app/scholarships','/app/scholarship-matches','/app/opportunities','/app/saved-searches','/app/compare','/app/pathfinder','/app/pathfinder/matcher','/app/pathfinder-roadmap','/app/profile','/app/discover-universities','/app/readiness','/app/applications','/app/deadlines','/app/tests','/app/budget','/app/cv-studio','/app/documents','/app/writing','/app/copilot','/app/research','/app/intelligence','/app/settings','/app/workspaces','/app/help','/app/pilot-feedback'];
const adminRoutes = ['/app/admin','/app/admin/contact','/app/admin/catalog','/app/admin/requirements','/app/admin/catalogue-ops','/app/admin/catalogue-review','/app/admin/completion','/app/admin/research-review','/app/admin/scholarships','/app/admin/commercial','/app/admin/analytics'];
const responsivePublic = new Set(['/','/universities','/programs','/scholarships','/privacy','/data-retention','/refunds','/product','/how-it-works','/for-students','/for-universities','/for-consultants','/pricing','/trust','/about','/benchmark','/faq','/ai-architecture','/book-demo']);
const responsiveStudent = new Set(['/app','/app/universities','/app/programs','/app/compare','/app/pathfinder','/app/pathfinder-roadmap','/app/discover-universities','/app/documents','/app/copilot','/app/applications','/app/settings','/app/workspaces']);
const responsiveAdmin = new Set(['/app/admin','/app/admin/catalogue-ops','/app/admin/catalogue-review','/app/admin/research-review','/app/admin/commercial','/app/admin/analytics']);
const axeRoutes = ['/','/privacy','/terms','/data-retention','/refunds','/universities','/programs','/scholarships','/app','/app/pathfinder','/app/discover-universities','/app/documents','/app/copilot','/app/workspaces','/app/admin','/app/admin/research-review','/app/admin/commercial','/app/admin/analytics','/app/pilot-feedback','/pricing','/about','/benchmark','/ai-architecture','/book-demo'];
const pool = new Pool({ connectionString: databaseUrl, max: 2 });
const browser = await chromium.launch({ headless: true });
const accounts = [];
const workspaceIds = [];
const catalogueIds = [];
const result = { schema: 'proofpath.ultimate-completion.browser-audit.v1', base, widths, publicRoutes, studentRoutes, adminRoutes, routes: [], accessibility: [], syntheticOnly: true };
await mkdir(outputDir, { recursive: true });

async function register(role) {
  const email = `ultimate-${role}-${Date.now()}-${randomBytes(4).toString('hex')}@proofpath.invalid`;
  const password = `Local-QA-${randomBytes(18).toString('base64url')}-71!`;
  const api = await import('playwright').then(({ request }) => request.newContext({ baseURL: base }));
  const csrfResponse = await api.get('/api/auth/csrf');
  if (!csrfResponse.ok()) throw new Error(`${role} QA account could not initialize CSRF (${csrfResponse.status()}).`);
  const csrf = (await csrfResponse.json()).csrfToken;
  const created = await api.post('/api/auth/register', { headers: { 'x-csrf-token': csrf }, data: { email, password, termsAccepted: true } });
  if (created.status() !== 201) throw new Error(`${role} QA account registration failed (${created.status()}).`);
  if (role === 'admin') await pool.query("UPDATE users SET role='admin' WHERE email=$1", [email]);
  accounts.push(email);
  const storageState = await api.storageState();
  const identityResponse = await api.get('/api/auth/me');
  const identity = identityResponse.ok() ? await identityResponse.json() : null;
  result.authenticatedRoles ??= {};
  result.authenticatedRoles[role] = identity?.user?.role ?? null;
  if (identity?.user?.role !== role) throw new Error(`${role} QA session was not authenticated as the expected role.`);
  await api.dispose();
  return storageState;
}

async function createEvidencePassportFixture() {
  const suffix = `${Date.now()}-${randomBytes(3).toString('hex')}`;
  const admin = await pool.query('SELECT id FROM users WHERE email=$1', [accounts.at(-1)]);
  const university = await pool.query(
    "INSERT INTO universities(official_name,country_code,city,institution_type,created_by,status,verification_status) VALUES($1,'FI','Helsinki','synthetic QA fixture',$2,'in_review','unverified') RETURNING id",
    [`Synthetic Evidence Passport ${suffix}`, admin.rows[0].id],
  );
  const id = university.rows[0].id;
  catalogueIds.push(id);
  const source = await pool.query(
    "INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://example.invalid/synthetic-university','Synthetic Evidence Passport source','Synthetic QA fixture publisher','official','officially_verified',now(),'permitted') RETURNING id",
    [id],
  );
  const sourceId = source.rows[0].id;
  for (const [field, value] of [
    ['official_name', `Synthetic Evidence Passport ${suffix}`],
    ['country_code', 'FI'],
    ['recognition_status', 'Synthetic test fixture only'],
  ]) {
    await pool.query(
      "INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())",
      [id, sourceId, field, value],
    );
  }
  await pool.query(
    "INSERT INTO catalogue_source_reviews(education_source_id,outcome,next_review_at,evidence_note,snapshot_sha256) VALUES($1,'verified',now()+interval '30 days','PRIVATE_BROWSER_QA_REVIEW_NOTE',$2)",
    [sourceId, 'a'.repeat(64)],
  );
  await pool.query(
    "INSERT INTO intelligence_source_snapshots(education_source_id,snapshot_sha256,changed_from_previous,change_summary) VALUES($1,$2,false,'PRIVATE_BROWSER_QA_CHANGE_NOTE')",
    [sourceId, 'b'.repeat(64)],
  );
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [id]);
  return { id, name: `Synthetic Evidence Passport ${suffix}` };
}

function capturePage(page, route, role) {
  let errors = [];
  let failedRequests = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => failedRequests.push({ url: request.url(), failure: request.failure()?.errorText ?? 'unknown' }));
  page.on('response', response => { if (response.status() >= 500) errors.push(`HTTP ${response.status()} ${response.url()}`); });
  return async (width, screenshot = false) => {
    errors = [];
    failedRequests = [];
    await page.setViewportSize({ width, height: 900 });
    let status = null;
    let navigationError = null;
    let authenticatedRole = null;
    try {
      const response = await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      status = response?.status() ?? null;
      await page.locator('body').waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForFunction(() => document.readyState === 'complete', undefined, { timeout: 10000 });
      if (role === 'student' || role === 'admin') {
        await page.locator('.account-row small').waitFor({ state: 'visible', timeout: 5000 });
        authenticatedRole = (await page.locator('.account-row small').innerText()).trim();
      }
      if (role === 'admin' && route === '/app/admin/analytics') {
        await page.getByRole('heading', { name: 'Recorded provider usage' }).waitFor({ state: 'visible', timeout: 8000 });
        result.aiOperationsPanelVisible = true;
      }
      await page.waitForTimeout(180);
    } catch (error) {
      navigationError = error instanceof Error ? error.message : String(error);
    }
    const state = await page.evaluate(() => {
      const unnamedControls = [...document.querySelectorAll('button,input,select,textarea,[role="button"]')].filter(element => {
        const label = element.getAttribute('aria-label') || element.getAttribute('name') || element.getAttribute('title');
        const labelledBy = element.getAttribute('aria-labelledby');
        const text = element.textContent?.trim();
        const associatedLabel = element.closest('label')?.textContent?.trim();
        return !label && !labelledBy && !text && !associatedLabel;
      }).length;
      return { width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth, title: document.title, h1: document.querySelector('h1')?.textContent?.trim() ?? '', unnamedControls };
    });
    const expectedRole = role === 'admin' ? 'Administrator' : role === 'student' ? 'Student account' : null;
    const finalPath = new URL(page.url()).pathname;
    const rolePass = !expectedRole || (authenticatedRole === expectedRole && finalPath.startsWith('/app'));
    const pass = !navigationError && status !== null && status < 400 && state.scrollWidth <= state.width && state.unnamedControls === 0 && errors.length === 0 && rolePass;
    const entry = { role, route, status, navigationError, finalPath, authenticatedRole, ...state, horizontalOverflow: state.scrollWidth > state.width, unnamedControls: state.unnamedControls, errors, failedRequests, pass };
    result.routes.push(entry);
    if (screenshot) await page.screenshot({ path: `${outputDir}/${role}-${route.replaceAll('/', '_') || 'home'}-${width}.png`, fullPage: true });
    return entry;
  };
}

try {
  const studentState = await register('student');
  const adminState = await register('admin');
  const passportFixture = await createEvidencePassportFixture();
  const studentContext = await browser.newContext({ storageState: studentState, viewport: { width: 390, height: 900 } });
  const studentPage = await studentContext.newPage();
  await studentPage.goto(`${base}/`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  result.localFonts = await studentPage.evaluate(async () => {
    const [sora, instrumentSerif] = await Promise.all([
      document.fonts.load('500 12px "Sora"'),
      document.fonts.load('400 18px "Instrument Serif"'),
    ]);
    return { soraLoaded: sora.length > 0, instrumentSerifLoaded: instrumentSerif.length > 0 };
  });
  if (!result.localFonts.soraLoaded || !result.localFonts.instrumentSerifLoaded) throw new Error('Locally hosted typography failed to load.');
  for (const route of publicRoutes) {
    const check = capturePage(studentPage, route, 'public');
    const routeWidths = responsivePublic.has(route) ? widths : [390, 1440];
    for (const width of routeWidths) await check(width, ['/', '/benchmark'].includes(route) && [390, 1440].includes(width));
  }
  const passportPath = `/universities/${passportFixture.id}`;
  for (const width of [390, 1440]) {
    const check = capturePage(studentPage, passportPath, 'public');
    const entry = await check(width, true);
    await studentPage.getByRole('heading', { name: 'Evidence Passport · source history' }).waitFor({ state: 'visible', timeout: 8000 });
    const passportText = await studentPage.locator('body').innerText();
    const fieldEvidenceVisible = passportText.toLowerCase().includes('recognition status') && passportText.includes('Synthetic test fixture only');
    const sourceHashVisible = passportText.includes('b'.repeat(64));
    const conflictLimitVisible = passportText.includes('Conflict status is not exposed');
    const privateReviewNotesHidden = !passportText.includes('PRIVATE_BROWSER_QA_');
    const pass = entry.pass && passportText.includes(passportFixture.name) && fieldEvidenceVisible && passportText.includes('Captured source SHA-256') && sourceHashVisible && conflictLimitVisible && privateReviewNotesHidden;
    result.evidencePassportSmoke = { route: passportPath, fieldEvidenceVisible, sourceHashVisible, conflictLimitVisible, privateReviewNotesHidden, pass };
    if (!pass) throw new Error(`Evidence Passport browser check failed at ${width}px.`);
  }
  await studentPage.goto(`${base}/benchmark`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await studentPage.locator('.benchmark-card').first().waitFor({ state: 'visible', timeout: 10000 });
  const initialBenchmarkCards = await studentPage.locator('.benchmark-card').count();
  await studentPage.getByRole('button', { name: 'Agency', exact: true }).click();
  const agencyBenchmarkCards = await studentPage.locator('.benchmark-card').count();
  await studentPage.getByRole('searchbox', { name: 'Search organizations or capabilities' }).fill('tracking');
  const trackingBenchmarkCards = await studentPage.locator('.benchmark-card').count();
  const scenarioHours = await studentPage.locator('.benchmark-scenario-result > strong').first().innerText();
  const scenarioValue = await studentPage.locator('.benchmark-scenario-money').innerText();
  result.benchmarkSmoke = {
    initialCards: initialBenchmarkCards,
    agencyCards: agencyBenchmarkCards,
    agencyCardsMatchingTracking: trackingBenchmarkCards,
    scenarioHours,
    scenarioValue,
    pass: initialBenchmarkCards === 10 && agencyBenchmarkCards === 2 && trackingBenchmarkCards === 2 && scenarioHours.includes('3.6') && scenarioValue.includes('1,800'),
  };
  if (!result.benchmarkSmoke.pass) throw new Error(`Benchmark interaction checks failed: ${JSON.stringify(result.benchmarkSmoke)}`);
  for (const route of studentRoutes) {
    const check = capturePage(studentPage, route, 'student');
    const routeWidths = responsiveStudent.has(route) ? widths : [390, 1440];
    for (const width of routeWidths) await check(width, route === '/app/pathfinder' && [390, 1440].includes(width) || route === '/app/discover-universities' && [390, 1440].includes(width));
  }
  await studentPage.goto(`${base}/app/discover-universities`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await studentPage.getByLabel('Subject or field').fill('Computer Science');
  await studentPage.getByRole('button', { name: /Search university pages/i }).click();
  await studentPage.getByText(/Live university discovery is not configured/i).waitFor({ state: 'visible', timeout: 8000 });
  result.universityDiscoveryDisabledFallbackVerified = true;
  await studentPage.goto(`${base}/app/workspaces`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  const workspaceName = `Synthetic Local Agency ${Date.now()}`;
  await studentPage.getByLabel('Workspace name').fill(workspaceName);
  await studentPage.getByLabel('Workspace type').selectOption('agency');
  await studentPage.getByRole('button', { name: /Create workspace/i }).click();
  await studentPage.getByRole('heading', { name: workspaceName }).waitFor({ state: 'visible', timeout: 8000 });
  const workspaceCreated = await studentPage.getByText(/Organization verification: not verified by ProofPath/i).count() > 0;
  const workspaceId = (await studentPage.locator('.workspace-id-line code').innerText()).trim();
  workspaceIds.push(workspaceId);
  result.workspaceUiSmoke = { created: workspaceCreated, pass: workspaceCreated };
  await studentPage.screenshot({ path: `${outputDir}/student-_app_workspaces-390.png`, fullPage: true });
  if (!workspaceCreated) throw new Error('Workspace create flow did not display the unverified-organization state.');
  await studentPage.setViewportSize({ width: 390, height: 900 });
  const deniedResponse = await studentPage.goto(`${base}/app/admin/research-review`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await studentPage.locator('.account-row small').waitFor({ state: 'visible', timeout: 5000 });
  result.studentVisibleRole = (await studentPage.locator('.account-row small').innerText()).trim();
  await studentPage.waitForTimeout(250);
  const deniedLayout = await studentPage.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, title: document.title }));
  const deniedApiResponse = await studentContext.request.get(`${base}/api/admin/research-review/packet`);
  result.studentAdminApiStatus = deniedApiResponse.status();
  result.studentAdminApiDenied = [401, 403].includes(deniedApiResponse.status());
  const studentAccessDenied = await studentPage.getByText(/administrator access required/i).count();
  result.studentAdminRouteDenied = studentAccessDenied > 0 && result.studentVisibleRole === 'Student account';
  result.routes.push({ role: 'student', route: '/app/admin/research-review', status: deniedResponse?.status() ?? null, ...deniedLayout, horizontalOverflow: deniedLayout.scrollWidth > deniedLayout.width, unnamedControls: 0, adminApiStatus: result.studentAdminApiStatus, errors: [], failedRequests: [], pass: result.studentAdminRouteDenied && result.studentAdminApiDenied && deniedLayout.scrollWidth <= deniedLayout.width });

  const adminContext = await browser.newContext({ storageState: adminState, viewport: { width: 390, height: 900 } });
  const adminPage = await adminContext.newPage();
  for (const route of adminRoutes) {
    const check = capturePage(adminPage, route, 'admin');
    const routeWidths = responsiveAdmin.has(route) ? widths : [390, 1440];
    for (const width of routeWidths) await check(width, ['/app/admin/research-review', '/app/admin/analytics'].includes(route) && [390, 1440].includes(width));
  }
  for (const route of axeRoutes) {
    const page = route.startsWith('/app/admin') ? adminPage : route.startsWith('/app') ? studentPage : adminPage;
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.locator('body').waitFor({ state: 'visible', timeout: 10000 });
    const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    result.accessibility.push({ route, violations: report.violations.map(item => ({
      id: item.id,
      impact: item.impact,
      help: item.help,
      nodes: item.nodes.length,
      targets: item.nodes.map(node => node.target),
      failureSummaries: item.nodes.map(node => node.failureSummary),
      contrast: item.nodes.flatMap(node => node.any.map(check => check.data).filter(data => data && typeof data.contrastRatio === 'number').map(data => ({
        foreground: data.fgColor,
        background: data.bgColor,
        ratio: data.contrastRatio,
        expected: data.expectedContrastRatio,
      }))),
    })) });
  }
  await studentPage.setViewportSize({ width: 390, height: 900 });
  await studentPage.goto(`${base}${passportPath}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  const passportAxe = await new AxeBuilder({ page: studentPage }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  result.accessibility.push({ route: passportPath, violations: passportAxe.violations.map(item => ({ id: item.id, impact: item.impact, help: item.help, nodes: item.nodes.length, targets: item.nodes.map(node => node.target), failureSummaries: item.nodes.map(node => node.failureSummary) })) });
  await studentContext.close();
  await adminContext.close();
} finally {
  await browser.close();
  if (workspaceIds.length) await pool.query('DELETE FROM customer_workspaces WHERE id = ANY($1::uuid[])', [workspaceIds]);
  if (catalogueIds.length) await pool.query('DELETE FROM universities WHERE id = ANY($1::uuid[])', [catalogueIds]);
  await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [accounts]);
  await pool.end();
}

result.failedRoutes = result.routes.filter(item => !item.pass);
result.seriousOrCriticalAccessibility = result.accessibility.flatMap(({ route, violations }) => violations.map(violation => ({ route, ...violation }))).filter(item => item.impact === 'serious' || item.impact === 'critical');
result.status = result.failedRoutes.length === 0 && result.authenticatedRoles?.student === 'student' && result.authenticatedRoles?.admin === 'admin' && result.studentAdminRouteDenied && result.studentAdminApiDenied && result.universityDiscoveryDisabledFallbackVerified && result.aiOperationsPanelVisible === true && result.benchmarkSmoke?.pass === true && result.workspaceUiSmoke?.pass === true && result.evidencePassportSmoke?.pass === true && result.localFonts?.soraLoaded === true && result.localFonts?.instrumentSerifLoaded === true && result.seriousOrCriticalAccessibility.length === 0 ? 'PASS' : 'FAIL';
await writeFile(`${outputDir}/browser-audit.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ status: result.status, checks: result.routes.length, failures: result.failedRoutes.length, accessibilityRoutes: result.accessibility.length, seriousOrCritical: result.seriousOrCriticalAccessibility.length, studentAdminRouteDenied: result.studentAdminRouteDenied, outputDir }, null, 2));
if (result.status !== 'PASS') process.exitCode = 1;
