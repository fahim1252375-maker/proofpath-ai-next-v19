import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { chromium, request } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const base = process.env.FINAL_RELEASE_BASE ?? 'http://127.0.0.1:4180';
const outputDir = process.env.FINAL_RELEASE_ARTIFACT_DIR ?? 'artifacts/v41-v45/browser';
const databaseUrl = process.env.DATABASE_URL;
const parsedDatabase = databaseUrl ? new URL(databaseUrl) : null;
if (!parsedDatabase || !['127.0.0.1', 'localhost', '::1'].includes(parsedDatabase.hostname) || !parsedDatabase.pathname.includes('proofpath_test')) {
  throw new Error('Calendar browser QA requires a loopback-only database whose name contains proofpath_test.');
}
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(new URL(base).origin)) {
  throw new Error('Calendar browser QA may only access the local loopback application.');
}

const pool = new Pool({ connectionString: databaseUrl, max: 1 });
const browser = await chromium.launch({ headless: true });
const suffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
const email = `calendar-ui-${suffix}@proofpath.invalid`;
const adminEmail = `calendar-ui-admin-${suffix}@proofpath.invalid`;
const password = `Local-Calendar-QA-${randomBytes(16).toString('base64url')}-42!`;
const result = { schema: 'proofpath.v41.calendar-settings-browser-smoke.v1', base, syntheticOnly: true, checks: [] };
let userId;
let adminId;
let api;
let context;
let adminApi;
let adminContext;

try {
  await mkdir(outputDir, { recursive: true });
  api = await request.newContext({ baseURL: base });
  const csrfResponse = await api.get('/api/auth/csrf');
  if (!csrfResponse.ok()) throw new Error(`CSRF initialization failed (${csrfResponse.status()}).`);
  const csrf = (await csrfResponse.json()).csrfToken;
  const registration = await api.post('/api/auth/register', { headers: { 'x-csrf-token': csrf }, data: { email, password, termsAccepted: true } });
  if (registration.status() !== 201) throw new Error(`Synthetic Student registration failed (${registration.status()}).`);
  const created = await registration.json();
  userId = created.user.id;
  await pool.query("UPDATE users SET age_band='unknown' WHERE id=$1", [userId]);
  context = await browser.newContext({ storageState: await api.storageState(), viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${base}/app/settings`, { waitUntil: 'domcontentloaded' });
  await page.getByText('Calendar linking is available only to adult Student accounts.').waitFor({ state: 'visible' });
  result.checks.push({ name: 'unknown-age student receives explicit eligibility message', pass: true });
  if (await page.getByRole('button', { name: /Connect (Google Calendar|Microsoft Outlook)/ }).count() !== 0) throw new Error('Ineligible Student was shown a calendar connect action.');
  result.checks.push({ name: 'unknown-age student has no connect action', pass: true });

  await pool.query("UPDATE users SET age_band='18_plus' WHERE id=$1", [userId]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Calendar sync' }).waitFor({ state: 'visible' });
  await page.getByText('Provider setup is not configured').first().waitFor({ state: 'visible' });
  const connectButtons = page.getByRole('button', { name: /Connect (Google Calendar|Microsoft Outlook)/ });
  if (await connectButtons.count() !== 2 || !(await connectButtons.nth(0).isDisabled()) || !(await connectButtons.nth(1).isDisabled())) {
    throw new Error('Unconfigured calendar providers should present two disabled connect actions.');
  }
  result.checks.push({ name: 'adult Student sees disabled connect actions until owner setup', pass: true });
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  result.accessibility = accessibility.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, failureSummary: node.failureSummary, contrast: node.any.map(check => check.data).filter(data => data && typeof data.contrastRatio === 'number').map(data => ({ foreground: data.fgColor, background: data.bgColor, ratio: data.contrastRatio, expected: data.expectedContrastRatio })) })) }));
  result.checks.push({ name: 'adult Student settings axe scan has no serious/critical violations', pass: !result.accessibility.some(item => item.impact === 'serious' || item.impact === 'critical') });
  await page.screenshot({ path: path.join(outputDir, 'calendar-settings-student-390.png'), fullPage: true });

  adminApi = await request.newContext({ baseURL: base });
  const adminCsrfResponse = await adminApi.get('/api/auth/csrf');
  if (!adminCsrfResponse.ok()) throw new Error(`Administrator CSRF initialization failed (${adminCsrfResponse.status()}).`);
  const adminRegistration = await adminApi.post('/api/auth/register', { headers: { 'x-csrf-token': (await adminCsrfResponse.json()).csrfToken }, data: { email: adminEmail, password, termsAccepted: true } });
  if (adminRegistration.status() !== 201) throw new Error(`Synthetic Administrator registration failed (${adminRegistration.status()}).`);
  adminId = (await adminRegistration.json()).user.id;
  await pool.query("UPDATE users SET role='admin' WHERE id=$1", [adminId]);
  adminContext = await browser.newContext({ storageState: await adminApi.storageState(), viewport: { width: 390, height: 844 } });
  const adminPage = await adminContext.newPage();
  await adminPage.goto(`${base}/app/settings`, { waitUntil: 'domcontentloaded' });
  await adminPage.locator('.account-row small').waitFor({ state: 'visible' });
  if ((await adminPage.locator('.account-row small').innerText()).trim() !== 'Administrator' || await adminPage.getByRole('heading', { name: 'Calendar sync' }).count() !== 0) {
    throw new Error('Calendar controls should remain unavailable to Administrator accounts.');
  }
  result.checks.push({ name: 'Administrator session does not expose Student calendar controls', pass: true });
  const adminAccessibility = await new AxeBuilder({ page: adminPage }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  result.adminAccessibility = adminAccessibility.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, failureSummary: node.failureSummary })) }));
  result.checks.push({ name: 'Administrator settings axe scan has no serious/critical violations', pass: !result.adminAccessibility.some(item => item.impact === 'serious' || item.impact === 'critical') });
  result.status = result.checks.every(item => item.pass) ? 'PASS' : 'FAIL';
} finally {
  await adminContext?.close();
  await context?.close();
  await adminApi?.dispose();
  await api?.dispose();
  if (userId) await pool.query('DELETE FROM users WHERE id=$1', [userId]);
  if (adminId) await pool.query('DELETE FROM users WHERE id=$1', [adminId]);
  await browser.close();
  await pool.end();
}

await writeFile(path.join(outputDir, 'calendar-settings-smoke.json'), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
if (result.status !== 'PASS') process.exitCode = 1;
