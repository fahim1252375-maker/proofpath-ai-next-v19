import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.PHASE31_WEB_BASE ?? 'http://127.0.0.1:4176';
const artifactDir = 'artifacts/phase3-1';
const widths = [390, 1440];
const routes = ['/', '/login', '/resources', '/docs', '/docs/ai', '/docs/data', '/docs/mcp', '/docs/prompts'];
const result = {
  base,
  routes,
  widths,
  syntheticOnly: true,
  lighthouse: 'NOT_RUN',
  lighthouseReason: 'The Lighthouse package/CLI is not installed in this repository; browser Performance APIs were used instead.',
  measurements: [],
};

await mkdir(artifactDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();

for (const width of widths) {
  await page.setViewportSize({ width, height: 900 });
  for (const route of routes) {
    await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
    const measurement = await page.evaluate(() => {
      const navigation = performance.getEntriesByType('navigation')[0];
      const resources = performance.getEntriesByType('resource');
      const lcp = performance.getEntriesByType('largest-contentful-paint').at(-1);
      const transferSize = resources.reduce((total, entry) => total + (entry.transferSize || 0), 0);
      const resourceCounts = resources.reduce((counts, entry) => {
        const type = entry.initiatorType || 'other';
        counts[type] = (counts[type] || 0) + 1;
        return counts;
      }, {});
      return {
        url: location.href,
        navigation: navigation ? {
          responseEnd: Math.round(navigation.responseEnd),
          domContentLoaded: Math.round(navigation.domContentLoadedEventEnd),
          loadEventEnd: Math.round(navigation.loadEventEnd),
          transferSize: navigation.transferSize || 0,
        } : null,
        lcpMs: lcp ? Math.round(lcp.startTime) : null,
        resourceCount: resources.length,
        transferSize,
        resourceCounts,
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      };
    });
    result.measurements.push({ width, route, ...measurement });
  }
}

result.status = result.measurements.every((item) => item.scrollWidth <= item.viewportWidth) ? 'PASS' : 'FAIL';
await writeFile(`${artifactDir}/performance-measurements.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ status: result.status, measurements: result.measurements.length, lighthouse: result.lighthouse }));
await context.close();
await browser.close();
