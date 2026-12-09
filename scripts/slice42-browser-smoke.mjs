import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { chromium } from 'playwright';

const base = process.env.BROWSER_BASE_URL ?? 'http://127.0.0.1:4174';
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required; provide an explicitly isolated browser-test database and never fall back to shared local PostgreSQL.');
if (/55439|proofpath-ai-next|pgdata/i.test(databaseUrl)) throw new Error('Refusing a browser smoke run against the shared ProofPath PostgreSQL resource; use a disposable database URL.');
const artifactDir = new URL('../artifacts/slice42-browser/', import.meta.url).pathname;
await mkdir(artifactDir, { recursive: true });
const suffix = Date.now();
const student = { email: `slice42-student-${suffix}@proofpath.invalid`, password: 'Slice42-browser-password-123' };
const admin = { email: `slice42-admin-${suffix}@proofpath.invalid`, password: 'Slice42-admin-password-123' };
const pool = new Pool({ connectionString: databaseUrl });
const checks = [];
const record = (name, status, detail = '') => checks.push({ name, status, detail });
const shot = async (page, name) => page.screenshot({ path: `${artifactDir}/${name}.png`, fullPage: true });
const text = async page => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
const requireText = async (page, expected, name) => {
  await page.waitForTimeout(900);
  const body = await text(page);
  if (!body.toLowerCase().includes(expected.toLowerCase())) throw new Error(`${name}: expected text ${expected}; body=${body.slice(-1200)}`);
};
const visit = async (page, path, expected, name) => {
  await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(350);
  await requireText(page, expected, name);
  await shot(page, name.replace(/[^a-z0-9]+/gi, '-').toLowerCase());
  record(name, 'PASS', path);
};

let seededOrg;
try {
  seededOrg = (await pool.query("INSERT INTO organizations(name,website_url) VALUES($1,'https://browser-smoke.invalid') RETURNING id", [`Slice 4.2 Browser Smoke ${suffix}`])).rows[0].id;
  const seededOpportunity = (await pool.query("INSERT INTO opportunities(organization_id,title,summary,category,country_code,degree_level,subject,status,verification_status) VALUES($1,$2,'Published browser smoke record','Education','GB','Bachelor','Computer Science','published','reviewed') RETURNING id", [seededOrg, `Browser Smoke Computer Science ${suffix}`])).rows[0].id;
  await pool.query("INSERT INTO opportunity_sources(opportunity_id,url,title,source_type,checked_at) VALUES($1,'https://browser-smoke.invalid/official','Official browser smoke source','official',now())", [seededOpportunity]);
  const browser = await chromium.launch({ headless: true });
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true });
  const page = await desktop.newPage();

  await page.goto(`${base}/register`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email address').fill(student.email);
  await page.getByLabel('Password').fill(student.password);
  await page.getByRole('checkbox', { name: /agree/i }).check();
  await page.getByRole('button', { name: /Create account/i }).click();
  await page.waitForURL(/\/app(?:$|\/)/);
  await requireText(page, 'Your next chapter', 'registration and dashboard');
  await shot(page, 'desktop-dashboard-after-registration');
  record('Student registration + terms acceptance', 'PASS', student.email);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await requireText(page, 'Your next chapter', 'session persistence');
  record('Session persistence after reload', 'PASS');

  for (const [path, expected, name] of [
    ['/app/opportunities', 'Opportunity', 'University/opportunity discovery'],
    ['/app/universities', 'Universities', 'University discovery'],
    ['/app/scholarships', 'Scholarships', 'Scholarship discovery'],
    ['/app/compare', 'Compare', 'Comparison Lab'],
    ['/app/budget', 'budget', 'Budget Planner'],
    ['/app/intelligence', 'Your grounded recommendations', 'Intelligence and smart matching'],
  ]) await visit(page, path, expected, name);

  await page.goto(`${base}/app/copilot`, { waitUntil: 'domcontentloaded' });
  await requireText(page, 'ProofPath Copilot', 'Copilot page');
  const directoryProbe = await page.request.get(`${base}/api/opportunities?q=Computer%20Science`);
  if (directoryProbe.status() !== 200) throw new Error(`published opportunity directory probe returned ${directoryProbe.status()}`);
  const composer = page.getByLabel('Ask ProofPath Copilot');
  await page.getByRole('button', { name: 'New' }).click();
  await page.waitForTimeout(500);
  await composer.fill('Computer Science');
  await page.getByRole('button', { name: 'Ask Copilot' }).click();
  await requireText(page, 'Browser smoke grounded response', 'Copilot streaming');
  await requireText(page, 'Official browser smoke source', 'Copilot citation rendering');
  await shot(page, 'desktop-copilot-stream-citation');
  record('AI Copilot streaming + completion usage path', 'PASS', 'local non-paid Responses-compatible mock');
  record('Citation rendering', 'PASS', 'official browser smoke source rendered');

  await composer.fill('Stop generation smoke');
  await page.getByRole('button', { name: 'Ask Copilot' }).click();
  await page.getByRole('button', { name: 'Stop generation' }).click();
  await requireText(page, 'Generation stopped', 'Copilot stop generation');
  record('Copilot stop generation', 'PASS');
  await page.getByRole('button', { name: 'Retry generation' }).click();
  await page.getByRole('button', { name: 'Stop generation' }).click();
  record('Copilot retry control', 'PASS');

  await page.getByLabel('Sign out').evaluate(element => element.click());
  await page.waitForTimeout(700);
  const loggedOut = await page.request.get(`${base}/api/auth/me`);
  if ((await loggedOut.json()).user) throw new Error('logout did not clear the session');
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  record('Logout', 'PASS');
  await page.getByLabel('Email address').fill(student.email);
  await page.getByLabel('Password').fill(student.password);
  await page.getByRole('button', { name: /Sign in/i }).click();
  await page.waitForURL(/\/app(?:$|\/)/);
  record('Login', 'PASS');

  await visit(page, '/app/admin', 'Administrator access required', 'Unauthorized admin access denied');
  const denied = await page.request.get(`${base}/api/admin/intelligence/research-queue`);
  if (denied.status() !== 403) throw new Error(`student admin API expected 403, got ${denied.status()}`);
  record('Unauthorized admin API access denied', 'PASS', 'HTTP 403');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/app`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Open navigation').click();
  await requireText(page, 'Verified intelligence', 'mobile navigation');
  await shot(page, 'mobile-navigation');
  record('Mobile responsive navigation', 'PASS', '390x844 viewport');

  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true });
  const adminPage = await adminContext.newPage();
  await adminPage.goto(`${base}/register`, { waitUntil: 'domcontentloaded' });
  await adminPage.getByLabel('Email address').fill(admin.email);
  await adminPage.getByLabel('Password').fill(admin.password);
  await adminPage.getByRole('checkbox', { name: /agree/i }).check();
  await adminPage.getByRole('button', { name: /Create account/i }).click();
  await adminPage.waitForURL(/\/app(?:$|\/)/);
  await pool.query("UPDATE users SET role='admin' WHERE email=$1", [admin.email]);
  await adminPage.reload({ waitUntil: 'domcontentloaded' });
  await visit(adminPage, '/app/admin', 'Opportunity review', 'Admin research review');
  await visit(adminPage, '/app/admin/catalogue-ops', 'Catalogue operations', 'Admin revalidation/catalogue queue');
  await adminContext.close();
  await desktop.close();
  await browser.close();
} catch (error) {
  record('Browser smoke execution', 'FAIL', error instanceof Error ? error.message : String(error));
  throw error;
} finally {
  if (seededOrg) await pool.query('DELETE FROM organizations WHERE id=$1', [seededOrg]).catch(() => undefined);
  await pool.end();
  await writeFile(`${artifactDir}/report.json`, JSON.stringify({ generatedAt: new Date().toISOString(), base, checks }, null, 2));
}

console.log(JSON.stringify({ checks }, null, 2));
if (checks.some(check => check.status === 'FAIL')) process.exitCode = 1;
