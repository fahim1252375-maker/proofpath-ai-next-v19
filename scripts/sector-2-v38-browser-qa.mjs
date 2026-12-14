import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'docs/sector2-v38');
const screenshots = path.join(output, 'screenshots');
await mkdir(screenshots, { recursive: true });

// These labelled UI fixtures exist only in this browser context. No API write or database is used.
let cataloguePayload = { universities: [
  { id: 'qa-fixture-gb', official_name: 'Synthetic QA Fixture — not a real institution', country_code: 'GB', city: 'Fixture City', verification_status: 'unverified' },
  { id: 'qa-fixture-jp', official_name: 'Second synthetic QA fixture — not a real institution', country_code: 'JP', city: 'Fixture Town', verification_status: 'unverified' },
] };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
const sceneModuleRequests = [];
page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
page.on('request', request => { if (request.url().includes('OrbitalAtlasScene')) sceneModuleRequests.push(request.url()); });
await page.route('**/api/education/universities?**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cataloguePayload) }));

await page.goto('http://127.0.0.1:4176/', { waitUntil: 'domcontentloaded' });
const sceneModuleRequestedBeforeScroll = sceneModuleRequests.length > 0;
await page.locator('.atlas-globe-feature').scrollIntoViewIfNeeded();
await page.locator('.atlas-globe-university-list button').first().waitFor();
await page.waitForTimeout(150);
const sceneModuleRequestedAfterScroll = sceneModuleRequests.length > 0;
const fixtureSearch = page.locator('.atlas-globe-search input');
await fixtureSearch.fill('Fixture City');
const citySearchCount = await page.locator('.atlas-globe-university-list li').count();
const zeroMarkersClaim = /no verified coordinates/i.test(await page.locator('.atlas-public-globe-figure figcaption').innerText());
await page.locator('.atlas-globe-search input').fill('');
await page.locator('.atlas-globe-country select').selectOption('JP');
const countryFilterCount = await page.locator('.atlas-globe-university-list li').count();
await page.locator('.atlas-globe-university-list button').first().click();
const selectedRecordVisible = await page.locator('.atlas-globe-selected').isVisible();
const profileHref = await page.locator('.atlas-globe-selected a').first().getAttribute('href');
await page.locator('.atlas-globe-search input').fill('no matching record');
const noMatchVisible = await page.getByText('No published university matches those filters.').isVisible();

const layout = [];
for (const width of [360, 390, 768, 1024, 1280, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('http://127.0.0.1:4176/', { waitUntil: 'domcontentloaded' });
  await page.locator('.atlas-public-hero').waitFor();
  const metrics = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  layout.push({ ...metrics, pass: metrics.document <= width && metrics.body <= width });
}

cataloguePayload = { universities: [] };
const screenshotErrors = [];
const fullPageAccessibility = [];
for (const width of [390, 768, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('http://127.0.0.1:4176/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.locator('.atlas-globe-feature').scrollIntoViewIfNeeded();
  await page.getByText('No published university records are available yet.').waitFor();
  if (width !== 768) await page.locator('.atlas-globe-feature').screenshot({ path: path.join(screenshots, `catalogue-empty-${width}.png`) });
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).include('.atlas-globe-feature').analyze();
  screenshotErrors.push({ width, violationCount: result.violations.length, violations: result.violations.map(item => ({ id: item.id, impact: item.impact, description: item.description, nodes: item.nodes.length })) });
  const fullResult = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  fullPageAccessibility.push({ width, violationCount: fullResult.violations.length, violations: fullResult.violations.map(item => ({ id: item.id, impact: item.impact, description: item.description, nodes: item.nodes.length })) });
}

const routeGuards = [];
for (const route of ['/app/student-journey', '/app/workspaces']) {
  await page.goto(`http://127.0.0.1:4176${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(250);
  routeGuards.push({ route, finalPath: new URL(page.url()).pathname, signedInRoleAvailable: false });
}

const report = {
  generatedAt: new Date().toISOString(),
  localOnly: true,
  fixturePolicy: 'Two synthetic, clearly labelled, unverified browser fixtures were intercepted in memory; no real institution, public catalogue record, API write or database was used. Screenshots use an empty response.',
  globe: { sceneModuleRequestedBeforeScroll, sceneModuleRequestedAfterScroll, citySearchCount, countryFilterCount, selectedRecordVisible, profileHref, noMatchVisible, zeroMarkersClaim },
  responsive: layout,
  accessibility: screenshotErrors,
  fullPageAccessibility,
  routeGuards,
  authenticatedRoleQA: { status: 'not run', reason: 'No authorized isolated local test accounts were available.' },
  errors,
};
await writeFile(path.join(output, 'browser-qa.json'), `${JSON.stringify(report, null, 2)}\n`);
await context.close();
await browser.close();
console.log(JSON.stringify(report, null, 2));
