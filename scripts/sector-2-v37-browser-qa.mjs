import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const outputDir = path.resolve(here, '../docs/sector2-v37');
const screenshotDir = path.join(outputDir, 'screenshots');
await mkdir(screenshotDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
await page.goto('http://127.0.0.1:4175/', { waitUntil: 'domcontentloaded' });
await page.evaluate(() => document.fonts.ready.then(() => true));
const heroNodes = page.locator('.atlas-hero-node');
await heroNodes.nth(2).click();
const heroWaypointSelectionWorks = /DEPART/i.test(await page.locator('.atlas-hero-note').innerText());
await heroNodes.nth(1).click();

const sectionShots = [
  ['hero', '.atlas-public-hero'],
  ['audiences', '#audiences'],
  ['pathway-student', '#journey'],
  ['discover-compare', '#discover'],
  ['eligibility-affordability', '#eligibility'],
  ['research', '#research'],
  ['evidence-passport', '#trust'],
  ['global-globe', '.atlas-globe-feature'],
  ['campus-diorama', '.atlas-campus-feature'],
  ['workspace-paths', '#plans'],
];
for (const [name, selector] of sectionShots) {
  const locator = page.locator(selector);
  await locator.scrollIntoViewIfNeeded();
  await locator.screenshot({ path: path.join(screenshotDir, `${name}-1440.png`) });
}

const layoutResults = [];
for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('http://127.0.0.1:4175/', { waitUntil: 'domcontentloaded' });
  await page.locator('.atlas-public-hero').waitFor();
  const layout = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  layoutResults.push({ width, ...layout, pass: layout.document <= width && layout.body <= width });
  if (width === 390) await page.screenshot({ path: path.join(screenshotDir, 'homepage-full-390.png'), fullPage: true });
  if (width === 1440) await page.screenshot({ path: path.join(screenshotDir, 'homepage-full-1440.png'), fullPage: true });
}

await page.setViewportSize({ width: 390, height: 900 });
await page.goto('http://127.0.0.1:4175/', { waitUntil: 'domcontentloaded' });
await page.locator('.atlas-signature-rail').waitFor();
const mobileStageRail = page.getByRole('tablist', { name: 'Student pathway stages' });
const mobileStageCount = await mobileStageRail.getByRole('tab').count();
const mobileRailMetrics = await mobileStageRail.evaluate(element => ({ scrollHeight: element.scrollHeight, clientHeight: element.clientHeight }));
const mobileFullJourneyVisible = mobileStageCount === 16 && mobileRailMetrics.scrollHeight <= mobileRailMetrics.clientHeight + 1;
await page.screenshot({ path: path.join(screenshotDir, 'homepage-full-390.png'), fullPage: true });

await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto('http://127.0.0.1:4175/', { waitUntil: 'domcontentloaded' });
const audienceTabs = page.getByRole('tablist', { name: 'Choose an audience pathway' });
await audienceTabs.getByRole('tab', { name: 'For agencies' }).click();
const agencyOverview = await page.locator('#audience-pathway-panel').innerText();
await audienceTabs.getByRole('tab', { name: 'For institutions' }).click();
const institutionOverview = await page.locator('#audience-pathway-panel').innerText();

const journeyTabs = page.getByRole('tablist', { name: 'Choose a pathway' });
await journeyTabs.getByRole('tab', { name: 'Agency & counsellors' }).click();
await page.getByRole('tab', { name: /Manage leads, follow-ups and CRM reporting/ }).click();
const agencyUnavailable = await page.locator('#signature-detail').innerText();
await journeyTabs.getByRole('tab', { name: 'Institutions' }).click();
await page.getByRole('tab', { name: /Review enquiries, applicants and decisions/ }).click();
const institutionUnavailable = await page.locator('#signature-detail').innerText();
await journeyTabs.getByRole('tab', { name: 'Student' }).click();
await page.getByRole('tab', { name: /Visa & pre-departure preparation/ }).click();
const studentStage = await page.locator('#signature-detail').innerText();
const studentStageTabs = page.getByRole('tablist', { name: 'Student pathway stages' });
await studentStageTabs.getByRole('tab').first().focus();
await page.keyboard.press('End');
const keyboardLastStage = await page.locator('#signature-step-title').innerText();
await page.keyboard.press('Home');
const keyboardFirstStage = await page.locator('#signature-step-title').innerText();

const searchForm = page.locator('.atlas-v37-search');
await searchForm.locator('input[name="q"]').fill('computer science');
await searchForm.locator('input[name="country"]').fill('GB');
await searchForm.locator('select[name="degree"]').selectOption('Master');
await searchForm.locator('input[name="subject"]').fill('Computer Science');
await searchForm.getByRole('button', { name: 'Search programmes' }).click();
await page.waitForURL('**/programs?**');
const searchUrl = new URL(page.url());

const axeResults = [];
for (const width of [390, 768, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('http://127.0.0.1:4175/', { waitUntil: 'domcontentloaded' });
  await page.locator('.atlas-v37-home').waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  axeResults.push({ width, violationCount: result.violations.length, violations: result.violations.map(item => ({ id: item.id, impact: item.impact, description: item.description, nodes: item.nodes.length })) });
}

const routeGuards = [];
for (const route of ['/app/pathfinder', '/app/workspaces']) {
  await page.goto(`http://127.0.0.1:4175${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(250);
  routeGuards.push({ route, finalPath: new URL(page.url()).pathname, signedInRoleAvailable: false });
}

const report = {
  generatedAt: new Date().toISOString(),
  viewports: layoutResults,
  interactions: {
    heroWaypointSelectionWorks,
    agencyOverviewContainsConsentBoundary: /consent|share/i.test(agencyOverview),
    institutionOverviewMarksUnavailable: /not available|not connected/i.test(institutionOverview),
    agencyCrmUnavailable: /unavailable/i.test(agencyUnavailable),
    institutionAdmissionsUnavailable: /unavailable/i.test(institutionUnavailable),
    studentSixteenStageBoundary: /status|personal/i.test(studentStage),
    studentLastStageName: /visa|pre-departure/i.test(studentStage),
    mobileStageCount,
    mobileStageRail: mobileRailMetrics,
    mobileFullJourneyVisible,
    keyboardNavigation: { lastStage: keyboardLastStage, firstStage: keyboardFirstStage },
    searchQuery: Object.fromEntries(searchUrl.searchParams.entries()),
    searchDestination: searchUrl.pathname,
  },
  accessibility: axeResults,
  routeGuards,
  authenticatedDashboards: { status: 'not tested', reason: 'No authorized local Student, Agency or Institution test account was configured in this frontend-only worktree.' },
  errors,
};
await writeFile(path.join(outputDir, 'browser-qa.json'), `${JSON.stringify(report, null, 2)}\n`);
await context.close();
await browser.close();
console.log(JSON.stringify(report, null, 2));
