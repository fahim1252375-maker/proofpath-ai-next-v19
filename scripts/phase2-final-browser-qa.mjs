import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.PHASE2_QA_BASE ?? 'http://127.0.0.1:4174';
const artifactDir = 'artifacts/phase2-final';
const routes = ['/', '/login', '/register', '/resources', '/onboarding', '/app/pathfinder', '/docs', '/privacy', '/terms'];
const widths = [360, 390, 768, 1024, 1280, 1440];
const results = [];
const browser = await chromium.launch({ headless: true });
await mkdir(artifactDir, { recursive: true });

for (const width of widths) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(`console:${message.text()}`); });
  page.on('pageerror', error => errors.push(`pageerror:${error.message}`));
  for (const route of routes) {
    const response = await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
    const state = await page.evaluate(() => ({
      width: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      title: document.title,
      headings: document.querySelectorAll('h1,h2,h3').length,
      controls: [...document.querySelectorAll('button,input,select,textarea')].filter(element => {
        const label = element.getAttribute('aria-label') || element.getAttribute('name');
        const labelledBy = element.getAttribute('aria-labelledby');
        const text = element.textContent?.trim();
        const associatedLabel = element.closest('label')?.textContent?.trim();
        return !label && !labelledBy && !text && !associatedLabel;
      }).length,
    }));
    results.push({ route, width, httpStatus: response?.status() ?? null, horizontalOverflow: state.scrollWidth > state.width, unnamedControls: state.controls, headings: state.headings, consoleErrors: errors.splice(0), pass: Boolean(response && response.status() < 400 && state.scrollWidth <= state.width && state.controls === 0) });
    if ((width === 390 || width === 1440) && ['/', '/login', '/register', '/resources', '/docs'].includes(route)) {
      const name = `${route === '/' ? 'home' : route.slice(1).replaceAll('/', '-')}-${width}.png`;
      await page.screenshot({ path: `${artifactDir}/${name}`, fullPage: true });
    }
  }
  await context.close();
}

await writeFile(`${artifactDir}/browser-qa.json`, `${JSON.stringify({ base, routes, widths, results }, null, 2)}\n`);
await browser.close();
console.log(JSON.stringify({ base, routeCount: routes.length, widths, checks: results.length, failures: results.filter(result => !result.pass).length, screenshotDir: artifactDir }, null, 2));
