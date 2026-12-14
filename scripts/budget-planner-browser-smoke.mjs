import { randomBytes } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import AxeBuilder from '@axe-core/playwright';
import { chromium, request } from 'playwright';

const base = process.env.BUDGET_BROWSER_BASE ?? 'http://127.0.0.1:4174';
const databaseUrl = process.env.DATABASE_URL;
const database = databaseUrl ? new URL(databaseUrl) : null;
const artifactDir = resolve(process.env.BUDGET_BROWSER_ARTIFACT_DIR ?? 'artifacts/v32/browser-budget-planner');
if (!database || !['127.0.0.1', 'localhost', '::1'].includes(database.hostname) || !database.pathname.includes('proofpath_test_budget_browser')) {
  throw new Error('Budget browser QA requires a loopback-only proofpath_test_budget_browser database.');
}
const origin = new URL(base);
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' || !origin.port) throw new Error('Budget browser QA may only use a local loopback HTTP app.');
try { await access(artifactDir); throw new Error(`Refusing to overwrite browser evidence at ${artifactDir}.`); }
catch (error) { if (error instanceof Error && error.message.startsWith('Refusing')) throw error; }
await mkdir(artifactDir, { recursive: true });

const pool = new Pool({ connectionString: databaseUrl, max: 2 });
const browser = await chromium.launch({ headless: true });
const suffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
const summary = { schema: 'proofpath.student-budget-export-browser-smoke.v1', syntheticOnly: true, localOnly: true, status: 'FAIL', checks: [] };
let student;
let budgetId = '';

async function registerStudent() {
  const api = await request.newContext({ baseURL: base });
  const csrfResponse = await api.get('/api/auth/csrf');
  if (!csrfResponse.ok()) throw new Error(`CSRF initialization failed (${csrfResponse.status()}).`);
  const { csrfToken } = await csrfResponse.json();
  const created = await api.post('/api/auth/register', {
    headers: { 'x-csrf-token': csrfToken },
    data: { email: `budget-${suffix}@proofpath.invalid`, password: `Local-QA-${randomBytes(18).toString('base64url')}-71!`, termsAccepted: true },
  });
  if (created.status() !== 201) throw new Error(`Synthetic Student registration failed (${created.status()}).`);
  const result = await created.json();
  const identity = await api.get('/api/auth/me');
  if (!identity.ok() || (await identity.json()).user.role !== 'student') throw new Error('Browser session is not authenticated as a Student.');
  return { id: String(result.user.id), api, storageState: await api.storageState() };
}

try {
  const state = await pool.query('SELECT current_database() AS name,count(*)::int AS migrations FROM schema_migrations');
  if (state.rows[0].name !== database.pathname.slice(1) || state.rows[0].migrations < 43) throw new Error('Expected an isolated budget browser database with all current migrations.');
  student = await registerStudent();
  const csrf = await student.api.get('/api/auth/csrf');
  const token = (await csrf.json()).csrfToken;
  const created = await student.api.post('/api/budgets', {
    headers: { 'x-csrf-token': token },
    data: { title: `Synthetic study plan ${suffix}`, targetCountry: 'GB', entryYear: 2028, currency: 'GBP' },
  });
  if (created.status() !== 201) throw new Error(`Budget creation failed (${created.status()}).`);
  const createdBody = await created.json();
  budgetId = String(createdBody.budget.id);
  const items = [
    { category: 'tuition', label: 'Synthetic tuition', amount: 10000, period: 'annual', isEstimate: true, sourceUrl: 'https://example.invalid/fees', sourceNotes: 'Synthetic fixture estimate only.' },
    { category: 'housing', label: 'Synthetic housing', amount: 800, period: 'monthly', isEstimate: true, sourceUrl: null, sourceNotes: '' },
    { category: 'scholarship', label: 'Synthetic funding', amount: 2000, period: 'annual', isEstimate: false, sourceUrl: null, sourceNotes: 'Student-entered planning amount.' },
  ];
  for (const item of items) {
    const response = await student.api.post(`/api/budgets/${budgetId}/items`, { headers: { 'x-csrf-token': token }, data: item });
    if (response.status() !== 201) throw new Error(`Budget item creation failed (${response.status()}).`);
  }
  const scenarioResponse = await student.api.post(`/api/budgets/${budgetId}/scenarios`, {
    headers: { 'x-csrf-token': token },
    data: { name: 'Synthetic scholarship scenario', scenarioType: 'scholarship', tuitionCoveragePercent: 50, annualLivingStipend: 1500, currency: 'GBP', hypothetical: true, notes: 'Synthetic hypothetical only.' },
  });
  if (scenarioResponse.status() !== 201) throw new Error(`Hypothetical scenario creation failed (${scenarioResponse.status()}).`);

  const context = await browser.newContext({ storageState: student.storageState, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  await page.goto(`${base}/app/budget`, { waitUntil: 'domcontentloaded' });
  const title = `Synthetic study plan ${suffix}`;
  await page.getByRole('heading', { name: title }).waitFor({ state: 'visible', timeout: 10000 });
  if (!(await page.getByText('GBP 19600.00', { exact: true }).count()) || !(await page.getByText('GBP 17600.00', { exact: true }).count())) {
    throw new Error('Budget totals did not annualize monthly housing and subtract entered funding.');
  }
  await page.getByText('Synthetic scholarship scenario', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: `Export ${title} budget summary` }).click(),
  ]);
  const exportPath = resolve(artifactDir, 'student-budget-summary.csv');
  await download.saveAs(exportPath);
  const csv = await readFile(exportPath, 'utf8');
  if (!csv.includes('"Summary","Estimated first-year costs","","19600.00","GBP"') || !csv.includes('Synthetic tuition') || !csv.includes('Synthetic scholarship scenario') || !csv.includes('hypothetical · 50.00% tuition coverage')) {
    throw new Error('Budget CSV omitted saved totals, line items or hypothetical scenario details.');
  }
  await page.getByText('Budget summary downloaded as CSV.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
  summary.checks.push({ name: 'student budget totals, hypothetical scenario and CSV export', pass: true });

  const responsive = [];
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const size = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    responsive.push({ ...size, noHorizontalOverflow: size.scrollWidth <= size.width });
  }
  if (responsive.some(size => !size.noHorizontalOverflow)) throw new Error(`Budget planner overflowed at a tested viewport: ${JSON.stringify(responsive)}`);
  summary.checks.push({ name: 'responsive budget planner viewports', measurements: responsive, pass: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  if (accessibility.violations.length) throw new Error(`Budget planner accessibility violations: ${JSON.stringify(accessibility.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, failureSummary: node.failureSummary })) })))}`);
  summary.checks.push({ name: 'budget planner passes Axe WCAG 2.1 AA tagged rules', violations: 0, pass: true });
  if (runtimeErrors.length) throw new Error(`Browser runtime errors: ${JSON.stringify(runtimeErrors)}`);
  await page.screenshot({ path: resolve(artifactDir, 'student-budget-planner-1280.png'), fullPage: true });
  summary.browserErrors = runtimeErrors;
  await context.close();
  await student.api.dispose();
  summary.status = 'PASS';
} finally {
  await browser.close();
  if (student?.id) await pool.query('DELETE FROM users WHERE id=$1', [student.id]);
  const leftovers = await pool.query(
    `SELECT (SELECT count(*)::int FROM users WHERE id=$1) AS users,
            (SELECT count(*)::int FROM study_budgets WHERE id=$2) AS budgets`,
    [student?.id ?? null, budgetId || null],
  );
  summary.cleanup = { verified: true, ...leftovers.rows[0] };
  if (Object.values(leftovers.rows[0]).some(count => count !== 0)) throw new Error(`Synthetic budget fixtures remain after cleanup: ${JSON.stringify(leftovers.rows[0])}`);
  await pool.end();
}

await writeFile(resolve(artifactDir, 'budget-planner-browser-smoke.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ status: summary.status, checks: summary.checks.length, cleanup: summary.cleanup, artifact: artifactDir }, null, 2));
if (summary.status !== 'PASS') process.exitCode = 1;
