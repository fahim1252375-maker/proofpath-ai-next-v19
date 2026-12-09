import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.FINAL_RELEASE_BASE ?? 'http://127.0.0.1:3001';
const outputDir = process.env.FINAL_RELEASE_ARTIFACT_DIR ?? 'artifacts/final-release/axe';
const routes = ['/', '/login', '/register', '/resources', '/docs', '/docs/ai', '/docs/data', '/docs/mcp', '/docs/prompts', '/privacy', '/terms'];
const result = { schema: 'proofpath.final-release.axe.v1', base, routes: [], violations: [], syntheticOnly: true };
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
for (const route of routes) {
  const page = await context.newPage();
  await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForTimeout(300);
  const report = await new AxeBuilder({ page }).analyze();
  const compact = report.violations.map(item => ({ id: item.id, impact: item.impact, help: item.help, nodes: item.nodes.length, targets: item.nodes.map(node => node.target) }));
  result.routes.push({ route, url: page.url(), violations: compact });
  result.violations.push(...compact.map(item => ({ route, ...item })));
  await page.close();
}
result.seriousOrCritical = result.violations.filter(item => item.impact === 'serious' || item.impact === 'critical');
result.status = result.seriousOrCritical.length === 0 ? 'PASS' : 'FAIL';
await writeFile(`${outputDir}/axe-audit.json`, `${JSON.stringify(result, null, 2)}\n`);
await context.close();
await browser.close();
console.log(JSON.stringify({ status: result.status, routes: result.routes.length, violations: result.violations.length, seriousOrCritical: result.seriousOrCritical.length }, null, 2));
