import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.PHASE31_WEB_BASE ?? 'http://127.0.0.1:4176';
const artifactDir = 'artifacts/phase3-1';
const email = `phase31-browser-${Date.now()}@proofpath.invalid`;
const password = 'Phase31BrowserPassword-88';
const widths = [390, 1440];
const routes = [
  '/app', '/app/pathfinder', '/app/intelligence', '/app/pathfinder-roadmap',
  '/app/atlas', '/app/universities', '/app/universities/1', '/app/programs', '/app/programs/1',
  '/app/scholarships', '/app/scholarships/1', '/app/scholarship-matches', '/app/opportunities', '/app/opportunities/1',
  '/app/saved-searches', '/app/compare', '/app/applications', '/app/readiness', '/app/deadlines', '/app/tests', '/app/budget',
  '/app/research', '/app/cv-studio', '/app/cv-studio/1', '/app/documents', '/app/writing', '/app/copilot', '/app/profile', '/app/settings',
  '/app/admin', '/app/admin/contact', '/app/admin/catalog', '/app/admin/requirements', '/app/admin/catalogue-ops', '/app/admin/catalogue-review', '/app/admin/completion', '/app/admin/scholarships', '/app/help'
];
const result = { base, widths, routes, syntheticOnly: true, checks: [], failures: [], unauthorizedAdmin: [] };
function record(name, pass, details = {}) { result.checks.push({ name, status: pass ? 'PASS' : 'FAIL', ...details }); if (!pass) result.failures.push(name); }

await mkdir(artifactDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
const page = await context.newPage();
await page.goto(`${base}/register`, { waitUntil: 'networkidle' });
await page.getByLabel('Full name').fill('Synthetic Phase 3.1 Student');
await page.getByLabel('Email address').fill(email);
await page.locator('input[autocomplete="new-password"]').first().fill(password);
await page.locator('input[autocomplete="new-password"]').nth(1).fill(password);
await page.getByRole('checkbox').check();
await page.getByRole('button', { name: /Create account/i }).click();
await page.waitForURL('**/onboarding');
record('Synthetic registration and authenticated session', page.url().endsWith('/onboarding'));

for (const width of widths) {
  await page.setViewportSize({ width, height: 900 });
  for (const route of routes) {
    const errors = [];
    const criticalApiFailures = [];
    const onConsole = message => { if (message.type() === 'error') errors.push(message.text()); };
    const onPageError = error => errors.push(error.message);
    const onResponse = response => { if (response.url().includes('/api/') && response.status() >= 500) criticalApiFailures.push({ status: response.status(), url: response.url() }); };
    page.on('console', onConsole); page.on('pageerror', onPageError); page.on('response', onResponse);
    const response = await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(650);
    const state = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      width: window.innerWidth,
      bodyText: (document.body.textContent ?? '').trim().length,
      headings: document.querySelectorAll('h1,h2,h3').length,
      loading: [...document.querySelectorAll('*')].some(element => /loading\.\.\.|loading…|restoring your/i.test(element.textContent ?? '') && element.children.length === 0),
      unnamed: [...document.querySelectorAll('button,a,input,select,textarea')].filter(element => {
        const label = element.getAttribute('aria-label') || element.getAttribute('aria-labelledby') || element.getAttribute('name') || element.textContent?.trim() || element.closest('label')?.textContent?.trim();
        return !label;
      }).length,
    }));
    const expectedApiErrors = errors.filter(error => /Failed to load resource: the server responded with a status of (400|403) \((Bad Request|Forbidden)\)/i.test(error));
    const browserErrors = errors.filter(error => !expectedApiErrors.includes(error));
    const pass = Boolean(response && response.status() < 400 && state.scrollWidth <= state.width && state.bodyText > 80 && state.unnamed === 0 && !criticalApiFailures.length && !browserErrors.length);
    record(`${width}px ${route}`, pass, { httpStatus: response?.status() ?? null, horizontalOverflow: state.scrollWidth > state.width, bodyText: state.bodyText, headings: state.headings, loading: state.loading, unnamedControls: state.unnamed, consoleErrors: browserErrors, expectedApiErrors, criticalApiFailures });
    if (route.startsWith('/app/admin')) result.unauthorizedAdmin.push({ width, route, httpStatus: response?.status() ?? null, bodyText: state.bodyText, deniedText: /administrator role required|admin|forbidden|not authorized/i.test((await page.locator('body').innerText()).slice(0, 5000)) });
    if ((route === '/app' || route === '/app/pathfinder' || route === '/app/compare' || route === '/app/documents') && (width === 390 || width === 1440)) await page.screenshot({ path: `${artifactDir}/${route.slice(5).replaceAll('/', '-') || 'dashboard'}-${width}.png`, fullPage: true });
    page.off('console', onConsole); page.off('pageerror', onPageError); page.off('response', onResponse);
  }
}

await page.goto(`${base}/app/pathfinder`, { waitUntil: 'networkidle' });
await page.setViewportSize({ width: 390, height: 900 });
const initialStageCount = await page.locator('.atlas-stage-list-body > button').count();
const chapterHeading = page.locator('.atlas-chapter-heading').first();
await chapterHeading.click();
const collapsedStageCount = await page.locator('.atlas-stage-list-body > button').count();
const collapsed = await chapterHeading.getAttribute('aria-expanded');
await chapterHeading.click();
const reopenedStageCount = await page.locator('.atlas-stage-list-body > button').count();
record('Mobile Pathfinder renders a vertical, collapsible 16-stage journey', initialStageCount === 16 && collapsedStageCount === 12 && reopenedStageCount === 16 && collapsed === 'false', { initialStageCount, collapsedStageCount, reopenedStageCount, collapsed });

result.summary = { status: result.failures.length ? 'FAIL' : 'PASS', routeChecks: result.routes.length * result.widths.length, checks: result.checks.length, failures: result.failures.length, adminRoutesChecked: result.unauthorizedAdmin.length, pathfinderStages: initialStageCount };
await writeFile(`${artifactDir}/authenticated-route-matrix.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result.summary));
await context.close();
await browser.close();
