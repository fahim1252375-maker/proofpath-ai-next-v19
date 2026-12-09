import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.BROWSER_BASE_URL ?? 'http://127.0.0.1:4174';
const dir = new URL('../artifacts/slice60-browser/', import.meta.url).pathname;
await mkdir(dir, { recursive: true });
const checks = [];
const check = (name, status, detail = '') => checks.push({ name, status, detail });
const student = { email: `slice60-${Date.now()}@synthetic.proofpath.invalid`, password: 'Slice60-synthetic-password-123' };
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto(`${base}/register`);
  await page.getByLabel('Email address').fill(student.email);
  await page.getByLabel('Password').fill(student.password);
  await page.getByRole('checkbox', { name: /agree/i }).check();
  await page.getByRole('button', { name: /Create account/i }).click();
  await page.waitForURL(/\/app/);
  check('Synthetic registration', 'PASS', student.email);

  const csrf = (await (await context.request.get(`${base}/api/auth/csrf`)).json()).csrfToken;
  const created = await context.request.post(`${base}/api/cvs`, { headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, data: JSON.stringify({ title: 'Slice 6.0 synthetic CV', template: 'modern' }) });
  const cvId = (await created.json()).cv.id;
  await page.route(`**/api/cvs/${cvId}/export`, route => route.fulfill({ status: 429, headers: { 'content-type': 'application/json', 'retry-after': '42' }, body: JSON.stringify({ error: { message: 'Too many PDF exports. Please try again later.' } }) }));
  await page.goto(`${base}/app/cv-studio/${cvId}`);
  await page.getByRole('button', { name: /Download PDF/i }).click();
  await page.waitForTimeout(300);
  const exportText = await page.locator('body').innerText();
  const retryVisible = exportText.includes('Try again in 42 seconds') && exportText.includes('draft was preserved');
  check('Export rate-limit feedback', retryVisible ? 'PASS' : 'FAIL', retryVisible ? 'HTTP 429 shows retry timing and draft preservation' : exportText.slice(-500));
  await page.screenshot({ path: `${dir}/desktop-export-rate-limit.png`, fullPage: true });

  for (const [path, name, expected] of [['/app/opportunities', 'desktop-opportunities', 'No published opportunities yet'], ['/app/applications', 'desktop-applications', 'Browse published opportunities']]) {
    await page.goto(`${base}${path}`);
    await page.waitForFunction(() => !document.body.innerText.includes('Searching the catalogue'), undefined, { timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(450);
    const text = await page.locator('body').innerText();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
    check(`${name} empty state`, text.includes(expected) && !overflow ? 'PASS' : 'FAIL', `${overflow ? 'overflow; ' : ''}${text.slice(-240)}`);
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  }
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, storageState: await context.storageState() });
  const mobilePage = await mobile.newPage();
  for (const [path, name] of [['/app/opportunities', 'mobile-opportunities'], ['/app/applications', 'mobile-applications']]) {
    await mobilePage.goto(`${base}${path}`);
    await mobilePage.waitForFunction(() => !document.body.innerText.includes('Searching the catalogue'), undefined, { timeout: 5000 }).catch(() => undefined);
    await mobilePage.waitForTimeout(450);
    const overflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
    check(`${name} responsive`, overflow ? 'FAIL' : 'PASS', overflow ? 'Horizontal overflow detected' : '390x844 viewport');
    await mobilePage.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  }
  await mobile.close();
  await context.close();
} catch (error) {
  check('Browser runner', 'FAIL', error instanceof Error ? error.message : String(error));
} finally {
  await browser.close();
}
await writeFile(`${dir}/report.json`, JSON.stringify({ generated_at: '2026-12-07', synthetic: true, checks }, null, 2) + '\n');
console.log(JSON.stringify({ checks }, null, 2));
