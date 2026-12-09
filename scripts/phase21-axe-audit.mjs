import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.PHASE21_WEB_BASE ?? 'http://127.0.0.1:4174';
const artifactDir = 'artifacts/phase2-1-final';
const publicRoutes = ['/', '/login', '/register', '/resources', '/privacy', '/terms'];
const result = { base, routes: [], seriousOrCritical: [], violations: [] };
await mkdir(artifactDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();

async function scan(route, label = route, waitForText = null) {
  await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(300);
  if (waitForText) await page.getByText(waitForText).first().waitFor({ timeout: 5000 });
  const report = await new AxeBuilder({ page }).analyze();
  const compact = report.violations.map(item => ({ id: item.id, impact: item.impact, help: item.help, nodes: item.nodes.length, details: item.nodes.map(node => ({ target: node.target, html: node.html, failureSummary: node.failureSummary })) }));
  result.routes.push({ route: label, url: page.url(), violations: compact });
  result.violations.push(...compact.map(item => ({ route: label, ...item })));
}

for (const route of publicRoutes) await scan(route);
await page.goto(`${base}/register`, { waitUntil: 'domcontentloaded' });
await page.locator('input[autocomplete="name"]').fill('Synthetic Axe Student');
await page.getByLabel('Email address').fill(`phase21-axe-${Date.now()}@proofpath.invalid`);
await page.locator('input[autocomplete="new-password"]').first().fill('Phase21AxePassword-88');
await page.locator('input[autocomplete="new-password"]').nth(1).fill('Phase21AxePassword-88');
await page.getByRole('checkbox').check();
await page.getByRole('button', { name: /Create account/i }).click();
await page.waitForTimeout(1000);
if (!page.url().endsWith('/onboarding')) await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' });
await page.getByText(/Start with your context|starting point is ready/i).waitFor();
await scan('/onboarding', 'authenticated /onboarding', /Start with your context|starting point is ready/i);
await scan('/app/pathfinder', 'authenticated /app/pathfinder', /Your journey, one clear next step/i);

result.seriousOrCritical = result.violations.filter(item => item.impact === 'serious' || item.impact === 'critical');
result.status = result.seriousOrCritical.length === 0 ? 'PASS_WITH_REVIEW' : 'FAIL';
await writeFile(`${artifactDir}/axe-audit.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ status: result.status, routes: result.routes.length, violations: result.violations.length, seriousOrCritical: result.seriousOrCritical.length }));
await context.close();
await browser.close();
