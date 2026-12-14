import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const baseUrl = 'http://127.0.0.1:4179';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '4179', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Vite exited before readiness (${server.exitCode}).`);
    try { if ((await fetch(baseUrl)).ok) { ready = true; break; } } catch { /* wait for the local dev server */ }
    await delay(200);
  }
  if (!ready) throw new Error('Timed out waiting for the local Vite server.');
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(`${baseUrl}/roadmap`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /Know what is ready/i }).waitFor();
  const initialCount = Number((await page.locator('.readiness-result-count').innerText()).match(/of (\d+)/)?.[1]);
  if (initialCount < 24) throw new Error(`Expected all roadmap modules, found ${initialCount}.`);
  const firstDetails = page.locator('.readiness-card-details').first();
  await firstDetails.locator('summary').click();
  if (!await firstDetails.locator('dt', { hasText: 'Still needed' }).isVisible()) throw new Error('Readiness details did not expand.');
  await firstDetails.locator('summary').click();

  await page.getByLabel('Audience').selectOption('Agency');
  const agencyLabels = await page.locator('.readiness-card .readiness-audience').allTextContents();
  if (!agencyLabels.length || agencyLabels.some(label => label !== 'Agency')) throw new Error('Agency filter returned a non-Agency capability.');
  await page.getByLabel('Audience').selectOption('all');
  await page.locator('.readiness-filters select').nth(1).selectOption('LOCAL READY');
  if (!await page.locator('.readiness-status-local-ready').count()) throw new Error('LOCAL READY status filter returned no matching capabilities.');
  await page.locator('.readiness-filters select').nth(1).selectOption('all');
  await page.getByLabel('Search capabilities').fill('document');
  const documentTitles = await page.locator('.readiness-card h3').allTextContents();
  if (!documentTitles.some(title => title.includes('Document'))) throw new Error('Document search did not find the document roadmap items.');
  await page.getByLabel('Search capabilities').fill('no-such-capability');
  await page.getByRole('heading', { name: 'No matching capabilities' }).waitFor();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  if (Number((await page.locator('.readiness-result-count').innerText()).match(/(\d+) of/)?.[1]) !== initialCount) throw new Error('Clear filters did not restore all capabilities.');

  const screenshotDirectory = 'artifacts/final-zero-cost-readiness-20261214';
  await mkdir(screenshotDirectory, { recursive: true });
  await page.screenshot({ path: `${screenshotDirectory}/roadmap-desktop.png`, fullPage: true });

  const widths = [360, 390, 768, 1024, 1280, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(40);
    const metrics = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    if (metrics.document > width + 1 || metrics.body > width + 1) throw new Error(`Horizontal overflow at ${width}px: ${JSON.stringify(metrics)}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${screenshotDirectory}/roadmap-mobile.png`, fullPage: true });

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  const serious = axe.violations.filter(item => item.impact === 'serious' || item.impact === 'critical');
  if (serious.length) throw new Error(`Axe reported serious/critical issues: ${serious.map(item => `${item.id}:${item.nodes.length}`).join(', ')}`);
  if (pageErrors.length) throw new Error(`Browser page errors: ${pageErrors.join(' | ')}`);
  console.log(JSON.stringify({ route: '/roadmap', modules: initialCount, agencyFilter: 'PASS', statusFilter: 'PASS', search: 'PASS', emptyStateReset: 'PASS', responsiveWidths: widths, horizontalOverflow: 'none', axeViolations: axe.violations.length, seriousCriticalViolations: 0, pageErrors: 0 }, null, 2));
} finally {
  await browser?.close();
  if (server.exitCode === null && server.signalCode === null) {
    server.kill('SIGTERM');
    await new Promise(resolve => server.once('exit', resolve));
  }
}
