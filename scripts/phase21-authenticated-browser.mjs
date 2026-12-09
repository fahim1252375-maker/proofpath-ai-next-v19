import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.PHASE21_WEB_BASE ?? 'http://127.0.0.1:4174';
const apiBase = `${base}/api`;
const artifactDir = 'artifacts/phase2-1-final';
const email = `phase21-browser-${Date.now()}@proofpath.invalid`;
const password = 'Phase21BrowserPassword-88';
const result = { base, syntheticOnly: true, checks: [], failures: [] };
function check(name, condition, details = {}) { result.checks.push({ name, status: condition ? 'PASS' : 'FAIL', ...details }); if (!condition) result.failures.push(name); if (!condition) throw new Error(name); }
async function apiRead(page, path) { return page.evaluate(async pathName => { const response = await fetch(`/api${pathName}`, { credentials: 'include' }); return { status: response.status, body: await response.json().catch(() => ({})) }; }, path); }
async function logout(page) { await page.evaluate(async () => { const csrfResponse = await fetch('/api/auth/csrf', { credentials: 'include' }); const csrf = (await csrfResponse.json()).csrfToken; await fetch('/api/auth/logout', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: '{}' }); }); }

await mkdir(artifactDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto(`${base}/register`, { waitUntil: 'domcontentloaded' });
await page.getByLabel('Full name').fill('Synthetic Browser Student');
await page.getByLabel('Email address').fill(email);
await page.locator('input[autocomplete="new-password"]').first().fill(password);
await page.locator('input[autocomplete="new-password"]').nth(1).fill(password);
await page.getByRole('checkbox').check();
await page.getByRole('button', { name: /Create account/i }).click();
await page.waitForURL('**/onboarding');
await page.getByLabel('Full name').fill('Synthetic Browser Student');
await page.getByLabel('Current country').fill('BD');
await page.getByLabel('Current education level').selectOption({ label: 'Undergraduate' });
await page.getByLabel('Graduation year').fill('2028');
await page.getByRole('button', { name: /Save and continue/i }).click();
await page.getByLabel('Intended study level').selectOption({ label: 'Bachelor' });
await page.getByLabel('Subject or field').fill('Biology');
await page.getByLabel(/Preferred destinations/i).fill('GB, CA');
await page.getByRole('button', { name: /Save and continue/i }).click();
await page.getByLabel('Target intake year').fill('2028');
await page.getByRole('checkbox').check();
await page.getByRole('button', { name: /Save and continue/i }).click();
await page.getByRole('heading', { name: /starting point is ready/i }).waitFor();
check('Onboarding review rendered', true);
await page.getByRole('button', { name: /Open Pathfinder/i }).click();
await page.waitForURL('**/app/pathfinder');
await page.locator('.atlas-stage-list-body > button').first().waitFor();
check('Authenticated Pathfinder rendered', await page.getByText('0/16', { exact: true }).isVisible());
check('All 16 stages rendered', await page.locator('.atlas-stage-list-body > button').count() === 16);
for (let index = 0; index < 16; index += 1) {
  await page.locator('.atlas-stage-list-body > button').nth(index).click();
  await page.getByText(`STAGE ${String(index + 1).padStart(2, '0')} / 16`, { exact: true }).waitFor();
}
check('All 16 stages navigable', true);
await page.getByRole('button', { name: /Mark complete/i }).click();
await page.getByText('1/16', { exact: true }).waitFor();
await page.screenshot({ path: `${artifactDir}/pathfinder-authenticated-390.png`, fullPage: true });
const persistedBeforeLogout = await apiRead(page, '/profiles/onboarding');
const profileBeforeLogout = await apiRead(page, '/profiles/me');
const milestoneBeforeLogout = await apiRead(page, '/pathfinder/milestones');
check('Completion persisted before logout', persistedBeforeLogout.body.progress?.current_step === 'complete');
check('Profile persisted before logout', profileBeforeLogout.body.profile?.display_name === 'Synthetic Browser Student');
check('Milestone persisted before logout', milestoneBeforeLogout.body.milestones?.some(item => item.status === 'completed'));
await logout(page);
await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
await page.getByLabel('Email address').fill(email);
await page.locator('input[autocomplete="current-password"]').fill(password);
await page.getByRole('button', { name: /Sign in/i }).click();
await page.waitForURL('**/app');
await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' });
await page.getByText(/starting point is ready/i).waitFor();
await page.screenshot({ path: `${artifactDir}/onboarding-authenticated-390.png`, fullPage: true });
const restoredProgress = await apiRead(page, '/profiles/onboarding');
const restoredProfile = await apiRead(page, '/profiles/me');
check('Completion restored after logout/login', restoredProgress.body.progress?.current_step === 'complete');
check('Profile restored after logout/login', restoredProfile.body.profile?.display_name === 'Synthetic Browser Student');
await page.goto(`${base}/app/pathfinder`, { waitUntil: 'domcontentloaded' });
await page.getByText('1/16', { exact: true }).waitFor();
check('Milestone restored after logout/login', await page.getByText('Completed', { exact: true }).first().isVisible());
result.summary = { status: result.failures.length ? 'FAIL' : 'PASS', routes: ['/register', '/onboarding', '/app/pathfinder'], stageCount: 16, onboardingCompletionRestored: true, profileRestored: true, milestoneRestored: true, syntheticEmailUsed: true };
await writeFile(`${artifactDir}/authenticated-browser-evidence.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result.summary));
await context.close();
await browser.close();
