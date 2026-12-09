import { chromium, firefox, webkit } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.FINAL_RELEASE_BASE ?? 'http://127.0.0.1:3001';
const outputDir = process.env.FINAL_RELEASE_ARTIFACT_DIR ?? 'artifacts/final-release/browser';
const routes = ['/', '/login', '/register', '/resources', '/docs', '/docs/ai', '/docs/data', '/docs/mcp', '/docs/prompts', '/privacy', '/terms'];
const widths = [390, 1440];
const runsPerCase = 3;
const representativeRoutes = new Set(['/', '/login', '/register', '/docs']);
const engines = { chromium, firefox, webkit };
const results = [];
await mkdir(outputDir, { recursive: true });

for (const [browserName, engine] of Object.entries(engines)) {
  const browser = await engine.launch({ headless: true });
  for (const width of widths) {
    for (const route of routes) {
      const runsForRoute = representativeRoutes.has(route) ? runsPerCase : 1;
      for (let run = 1; run <= runsForRoute; run += 1) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'en-US' });
        const page = await context.newPage();
        const errors = [];
        const failedRequests = [];
        page.on('console', message => { if (message.type() === 'error') errors.push(`console:${message.text()}`); });
        page.on('pageerror', error => errors.push(`pageerror:${error.message}`));
        page.on('requestfailed', request => failedRequests.push({ url: request.url(), failure: request.failure()?.errorText ?? 'unknown' }));
        let status = null;
        let navigationError = null;
        try {
          const response = await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
          status = response?.status() ?? null;
          await page.waitForTimeout(150);
        } catch (error) {
          navigationError = error instanceof Error ? error.message : String(error);
        }
        let state = { width, scrollWidth: width, title: '', headings: 0, unnamedControls: 0 };
        try {
          state = await page.evaluate(() => {
            const controls = [...document.querySelectorAll('button,input,select,textarea,[role="button"]')].filter(element => {
              const label = element.getAttribute('aria-label') || element.getAttribute('name') || element.getAttribute('title');
              const labelledBy = element.getAttribute('aria-labelledby');
              const text = element.textContent?.trim();
              const associatedLabel = element.closest('label')?.textContent?.trim();
              return !label && !labelledBy && !text && !associatedLabel;
            }).length;
            return { width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth, title: document.title, headings: document.querySelectorAll('h1,h2,h3').length, unnamedControls: controls };
          });
        } catch (error) {
          navigationError = navigationError ?? (error instanceof Error ? error.message : String(error));
        }
        const pass = Boolean(!navigationError && status !== null && status < 400 && state.scrollWidth <= state.width && state.unnamedControls === 0 && errors.length === 0);
        const functionalPass = Boolean(!navigationError && status !== null && status < 400 && state.scrollWidth <= state.width && state.unnamedControls === 0);
        results.push({ browser: browserName, width, route, run, status, navigationError, ...state, horizontalOverflow: state.scrollWidth > state.width, errors, failedRequests, functionalPass, pass: functionalPass && errors.length === 0 });
        if (run === 1 && (route === '/' || route === '/docs') && (width === 390 || width === 1440)) {
          await page.screenshot({ path: `${outputDir}/${browserName}-${route === '/' ? 'home' : 'docs'}-${width}.png`, fullPage: true });
        }
        await page.close().catch(() => undefined);
        await context.close().catch(() => undefined);
      }
    }
  }
  await browser.close();
}

const summary = {
  schema: 'proofpath.final-release.browser-audit.v1',
  base,
  routes,
  widths,
  runsPerCase,
  representativeRoutes: [...representativeRoutes],
  browserCount: Object.keys(engines).length,
  checks: results.length,
  failures: results.filter(result => !result.pass).length,
  results,
};
await writeFile(`${outputDir}/browser-audit.json`, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ schema: summary.schema, checks: summary.checks, failures: summary.failures, outputDir }, null, 2));
