import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.PHASE31_WEB_BASE ?? 'http://127.0.0.1:4176';
const artifactDir = 'artifacts/phase3-1';
const routes = ['/', '/login', '/register', '/resources', '/privacy', '/terms', '/app', '/app/pathfinder', '/app/compare', '/app/budget', '/app/documents', '/app/writing', '/app/settings', '/app/admin', '/app/admin/catalogue-review'];
const result = { base, routes: [], violations: [], seriousOrCritical: [], syntheticOnly: true };
await mkdir(artifactDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
const page = await context.newPage();

async function scan(route, label = route) {
  await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(450);
  const report = await new AxeBuilder({ page }).analyze();
  const compact = report.violations.map(item => ({ id: item.id, impact: item.impact, help: item.help, nodes: item.nodes.length, targets: item.nodes.map(node => node.target) }));
  result.routes.push({ route: label, url: page.url(), violations: compact });
  result.violations.push(...compact.map(item => ({ route: label, ...item })));
}

for (const route of routes.slice(0, 6)) await scan(route);
await page.goto(`${base}/register`, { waitUntil: 'networkidle' });
await page.getByLabel('Full name').fill('Synthetic Phase 3.1 Axe Student');
await page.getByLabel('Email address').fill(`phase31-axe-${Date.now()}@proofpath.invalid`);
await page.locator('input[autocomplete="new-password"]').first().fill('Phase31AxePassword-88');
await page.locator('input[autocomplete="new-password"]').nth(1).fill('Phase31AxePassword-88');
await page.getByRole('checkbox').check();
await page.getByRole('button', { name: /Create account/i }).click();
await page.waitForURL('**/onboarding');
for (const route of routes.slice(6)) await scan(route, `authenticated ${route}`);
result.seriousOrCritical = result.violations.filter(item => item.impact === 'serious' || item.impact === 'critical');
result.status = result.seriousOrCritical.length === 0 ? 'PASS' : 'FAIL';
await writeFile(`${artifactDir}/axe-route-audit.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ status: result.status, routes: result.routes.length, violations: result.violations.length, seriousOrCritical: result.seriousOrCritical.length }));
await context.close();
await browser.close();
