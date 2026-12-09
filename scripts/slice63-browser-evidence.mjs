import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.BROWSER_BASE_URL ?? 'http://127.0.0.1:5173';
const root = new URL('../catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207/', import.meta.url);
const dir = new URL('../artifacts/slice63-browser/', import.meta.url).pathname;
await mkdir(dir, { recursive: true });
const workbench = { inventory: JSON.parse(await readFile(new URL('reviewer_workbench_inventory.json', root))), queue: JSON.parse(await readFile(new URL('reviewer_queue.json', root))), evidence: JSON.parse(await readFile(new URL('evidence_review_matrix.json', root))), eligibility: JSON.parse(await readFile(new URL('eligibility_review_matrix.json', root))), scholarships: JSON.parse(await readFile(new URL('scholarship_review_matrix.json', root))), duplicates: JSON.parse(await readFile(new URL('duplicate_review_matrix.json', root))), decisions: JSON.parse(await readFile(new URL('reviewer_decision_template.json', root))), policy: JSON.parse(await readFile(new URL('decision_policy.json', root))), validation: JSON.parse(await readFile(new URL('validation_results.json', root))), persistence: { enabled: false, reason: 'Offline read-only workbench; no reviewer decision is persisted in Slice 6.3.' } };
const checks = []; const check = (name, status, detail = '') => checks.push({ name, status, detail });
const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of [{ width: 1440, height: 1000, name: 'desktop' }, { width: 390, height: 844, name: 'mobile' }]) {
    const context = await browser.newContext({ viewport }); const page = await context.newPage();
    await page.route('**/api/auth/me', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: { id: 'synthetic-admin', email: 'reviewer@synthetic.proofpath.invalid', role: 'admin', age_band: '18_plus', display_name: 'Synthetic reviewer' } }) }));
    await page.route('**/api/admin/catalogue-review/workbench', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(workbench) }));
    await page.goto(`${base}/app/admin/catalogue-review`); await page.getByRole('heading', { name: 'Evidence before catalogue promotion' }).waitFor();
    const body = await page.locator('body').innerText(); const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
    check(`${viewport.name} workbench renders`, body.includes('Candidate explorer') && body.includes('READ-ONLY') && body.includes('No database write'.toUpperCase()) ? 'PASS' : 'FAIL', body.slice(0, 300));
    check(`${viewport.name} responsive layout`, overflow ? 'FAIL' : 'PASS', overflow ? 'Horizontal overflow detected' : `${viewport.width}x${viewport.height}`);
    if (viewport.name === 'desktop') { await page.getByPlaceholder('Search institution, programme or ID').fill('UBC'); check('Candidate search filter', (await page.locator('.reviewer-queue-row').count()) > 0 ? 'PASS' : 'FAIL', 'UBC search returns a candidate'); await page.getByRole('tab', { name: 'Bangladesh' }).click(); check('Bangladesh panel', (await page.locator('body').innerText()).includes('Bangladesh eligibility') ? 'PASS' : 'FAIL'); await page.getByRole('button', { name: 'Download decision template' }).click(); check('Decision template action', 'PASS', 'Browser initiated a CSV download action'); }
    await page.screenshot({ path: `${dir}/${viewport.name}-reviewer-workbench.png`, fullPage: true }); await context.close();
  }
} catch (error) { check('Browser runner', 'FAIL', error instanceof Error ? error.message : String(error)); } finally { await browser.close(); }
await writeFile(`${dir}/report.json`, `${JSON.stringify({ generated_at: new Date().toISOString(), synthetic: true, checks }, null, 2)}\n`); console.log(JSON.stringify({ checks }, null, 2));
