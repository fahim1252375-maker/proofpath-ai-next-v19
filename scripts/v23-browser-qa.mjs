import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const base = process.env.BROWSER_BASE_URL ?? 'http://127.0.0.1:4178';
const publicRoutes = [
  '/', '/about', '/search', '/universities', '/universities/00000000-0000-0000-0000-000000000000',
  '/programs', '/programs/00000000-0000-0000-0000-000000000000', '/scholarships', '/scholarships/00000000-0000-0000-0000-000000000000',
  '/contact', '/features/pathfinder', '/features/cv-studio', '/features/document-center', '/login', '/register', '/onboarding', '/forgot-password', '/reset-password', '/verify-email',
  '/privacy', '/terms', '/atlas-preview', '/resources', '/docs/prompts', '/docs', '/docs/data', '/docs/ai', '/docs/mcp',
];
const studentRoutes = [
  '/app', '/app/opportunities', '/app/opportunities/00000000-0000-0000-0000-000000000000', '/app/universities',
  '/app/universities/00000000-0000-0000-0000-000000000000', '/app/programs', '/app/programs/00000000-0000-0000-0000-000000000000',
  '/app/scholarships', '/app/scholarships/00000000-0000-0000-0000-000000000000', '/app/compare', '/app/atlas', '/app/scholarship-matches',
  '/app/pathfinder-roadmap', '/app/copilot', '/app/applications', '/app/deadlines', '/app/tests', '/app/budget', '/app/research',
  '/app/saved-searches', '/app/cv-studio', '/app/cv-studio/00000000-0000-0000-0000-000000000000', '/app/documents', '/app/writing',
  '/app/readiness', '/app/pathfinder', '/app/pathfinder/matcher', '/app/intelligence', '/app/profile', '/app/settings',
  '/app/admin', '/app/admin/contact', '/app/admin/catalog', '/app/admin/requirements', '/app/admin/catalogue-ops',
  '/app/admin/catalogue-review', '/app/admin/completion', '/app/admin/research-review', '/app/admin/scholarships', '/app/help',
];
const routes = [...publicRoutes, ...studentRoutes];
const viewportWidths = [360, 390, 768, 1024, 1280, 1440];
const runStamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
const outputDir = process.env.BROWSER_OUTPUT_DIR ?? `artifacts/v23/browser-${runStamp}`;
const checks = [];
const interactionChecks = [];
const pageErrors = [];
const consoleErrors = [];
const httpErrors = [];
const threeRequests = [];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.on('pageerror', error => pageErrors.push(error.message));
page.on('request', request => {
  if (/\/three(?:\.module)?[^/?]*\.js(?:\?|$)/.test(request.url())) threeRequests.push(request.url());
});
page.on('console', message => {
  if (message.type() !== 'error') return;
  const text = message.text();
  // Chromium also emits these for the deliberate invalid-ID and admin-denial
  // API probes. Their HTTP responses are recorded and classified below.
  if (/Failed to load resource: the server responded with a status of (400|401|403)/.test(text)) return;
  consoleErrors.push(text);
});
page.on('response', response => {
  if (response.status() >= 400) {
    const pathname = new URL(response.url()).pathname;
    const expected = (response.status() === 400 && /\/(universities|programs|scholarships|opportunities)\/00000000-0000-0000-0000-000000000000$/.test(pathname))
      || (response.status() === 400 && /\/cvs\/00000000-0000-0000-0000-000000000000$/.test(pathname))
      || (response.status() === 401 && pathname === '/api/admin/research-review/packet')
      || (response.status() === 403 && pathname.startsWith('/api/admin/'));
    httpErrors.push({ pathname, status: response.status(), expected });
  }
});

async function visit(route, width, authenticated) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
  try {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.locator('body').waitFor({ state: 'visible', timeout: 5000 });
  } catch (error) {
    console.error(JSON.stringify({ event: 'browser_route_visit_failed', route, width, url: page.url(), error: error instanceof Error ? error.message : String(error), bodyText: await page.locator('body').textContent().catch(() => null) }));
    throw error;
  }
  await page.waitForTimeout(100);
  const location = new URL(page.url());
  const gated = route.startsWith('/app/') || route === '/app';
  const expectedPath = authenticated && route === '/login' ? '/app' : route;
  const passed = authenticated ? location.pathname === expectedPath : !gated || location.pathname === '/login';
  const metrics = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth, title: document.title }));
  checks.push({ route, width, authenticated, status: passed && metrics.scrollWidth <= metrics.width + 1 ? 'PASS' : 'FAIL', landedAt: location.pathname, overflow: metrics.scrollWidth > metrics.width + 1, title: metrics.title });
}

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: /your future abroad deserves/i }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(250);
  const threeRequestsAtHome = threeRequests.length;
  const homeMetadata = await page.evaluate(() => ({
    descriptionCount: document.querySelectorAll('meta[name="description"]').length,
    openGraphTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content'),
    socialDescription: document.querySelector('meta[name="twitter:description"]')?.getAttribute('content'),
    canonicalPath: new URL(document.querySelector('link[rel="canonical"]')?.href ?? location.href).pathname,
    openGraphUrl: new URL(document.querySelector('meta[property="og:url"]')?.getAttribute('content') ?? location.href).pathname,
  }));
  interactionChecks.push({ name: 'homepage has one description and route-aware social metadata', pass: homeMetadata.descriptionCount === 1 && Boolean(homeMetadata.openGraphTitle) && Boolean(homeMetadata.socialDescription) && homeMetadata.canonicalPath === '/' && homeMetadata.openGraphUrl === '/', homeMetadata });
  interactionChecks.push({ name: 'globe implementation is absent from the initial home load', pass: threeRequestsAtHome === 0, threeRequestsAtHome });
  await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.getByRole('button', { name: 'Open navigation' });
  await menu.click();
  const expandedBeforeEscape = await page.getByRole('button', { name: 'Close navigation' }).getAttribute('aria-expanded');
  await page.keyboard.press('Escape');
  const expandedAfterEscape = await page.getByRole('button', { name: 'Open navigation' }).getAttribute('aria-expanded');
  interactionChecks.push({ name: 'mobile navigation closes with Escape', pass: expandedBeforeEscape === 'true' && expandedAfterEscape === 'false' });
  for (const [route, expected] of [['/features/cv-studio', '/app/cv-studio'], ['/features/document-center', '/app/documents']]) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    const action = await page.getByRole('link', { name: /open this feature/i }).getAttribute('href');
    interactionChecks.push({ name: `${route} links to its workspace module`, pass: action === expected, action });
  }
  await page.goto(`${base}/search`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(100);
  const searchMetadata = await page.evaluate(() => ({
    descriptionCount: document.querySelectorAll('meta[name="description"]').length,
    canonicalPath: new URL(document.querySelector('link[rel="canonical"]')?.href ?? location.href).pathname,
    openGraphDescription: document.querySelector('meta[property="og:description"]')?.getAttribute('content'),
  }));
  interactionChecks.push({ name: 'catalogue metadata follows the current route', pass: searchMetadata.descriptionCount === 1 && searchMetadata.canonicalPath === '/search' && Boolean(searchMetadata.openGraphDescription), searchMetadata });
  await visit('/app/profile', 1440, false);
  const unique = Date.now();
  const email = `v23-browser-${unique}@proofpath.invalid`;
  const password = `V23Temporary-${unique}-Only!`;
  await page.goto(`${base}/register`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Full name').fill('V23 Synthetic Browser Account');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.locator('input[type="checkbox"]').check();
  await page.getByRole('button', { name: /create account/i }).click();
  await page.waitForURL('**/onboarding', { timeout: 10000 });
  await visit('/app/profile', 1440, true);
  const studentResearchApiStatus = await page.evaluate(async () => (await fetch('/api/admin/research-review/packet')).status);
  await page.goto(`${base}/app/admin/research-review`, { waitUntil: 'domcontentloaded' });
  const studentStageButtonCount = await page.getByRole('button', { name: 'Stage 71 candidates' }).count();
  interactionChecks.push({ name: 'student cannot read or stage the private research packet', pass: studentResearchApiStatus === 403 && studentStageButtonCount === 0, apiStatus: studentResearchApiStatus, stageButtonCount: studentStageButtonCount });
  await context.clearCookies();
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  const anonymousResearchApiStatus = await page.evaluate(async () => (await fetch('/api/admin/research-review/packet')).status);
  interactionChecks.push({ name: 'anonymous browser request cannot read the private research packet', pass: anonymousResearchApiStatus === 401, apiStatus: anonymousResearchApiStatus });
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL('**/app', { timeout: 10000 });

  await page.goto(`${base}/search?q=robotics&country=FI`, { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('Search university, programme or award').waitFor();
  const degreeOptions = await page.getByLabel('Degree level').locator('option').evaluateAll(options => options.map(option => ({ label: option.textContent?.trim(), value: option.value })));
  interactionChecks.push({ name: 'degree filter has a single empty choice and supports retained catalogue value', pass: degreeOptions.filter(option => option.value === '').length === 1 && degreeOptions.some(option => option.value === 'undergraduate') });
  const fundingFilter = page.getByPlaceholder('Funding details (e.g. tuition)');
  const applicantCountryFilter = page.getByPlaceholder('Applicant country code');
  const sortOptions = await page.getByLabel('Sort results').locator('option').evaluateAll(options => options.map(option => ({ label: option.textContent?.trim(), value: option.value })));
  await fundingFilter.fill('tuition');
  await applicantCountryFilter.fill('BD');
  await page.getByLabel('Sort results').selectOption('deadline');
  await page.waitForFunction(() => {
    const params = new URLSearchParams(location.search);
    return params.get('funding') === 'tuition' && params.get('applicantCountry') === 'BD' && params.get('sort') === 'deadline';
  });
  interactionChecks.push({ name: 'funding, applicant-country and deadline filters persist in the global search URL', pass: sortOptions.some(option => option.value === 'deadline') && sortOptions.some(option => option.value === 'name') });
  await page.getByRole('navigation', { name: 'Catalogue sections' }).getByRole('link', { name: 'Universities' }).click();
  await page.waitForURL('**/universities');
  await page.goBack({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const query = document.querySelector('input[placeholder="Search university, programme or award"]')?.value;
    const country = document.querySelector('input[placeholder="Country code"]')?.value;
    return query === 'robotics' && country === 'FI';
  });
  const restoredFilters = await page.evaluate(() => ({
    query: document.querySelector('input[placeholder="Search university, programme or award"]')?.value,
    country: document.querySelector('input[placeholder="Country code"]')?.value,
  }));
  interactionChecks.push({ name: 'search filters restore on browser history navigation', pass: restoredFilters.query === 'robotics' && restoredFilters.country === 'FI', restoredFilters });

  for (const width of viewportWidths) {
    for (const route of routes) await visit(route, width, true);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/app/atlas`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(document.querySelector('[data-webgl-ready="true"], [data-webgl-fallback="true"]')), { timeout: 10000 });
  interactionChecks.push({ name: 'globe chunk is deferred from the initial page and loads on demand', pass: threeRequestsAtHome === 0 && threeRequests.length > 0, requestsAtHome: threeRequestsAtHome, requestsAfterAtlas: threeRequests.length });

  const axePages = [];
  for (const width of viewportWidths) {
    for (const route of ['/', '/about', '/search', '/universities', '/programs', '/scholarships', '/login']) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
      await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(250);
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      axePages.push({ route, width, violations: result.violations.map(item => ({ id: item.id, impact: item.impact, description: item.description, nodes: item.nodes.map(node => ({ target: node.target, failureSummary: node.failureSummary })) })) });
    }
  }

  await mkdir(outputDir, { recursive: true });
  const report = { schema: 'proofpath.v23.browser-qa.v1', generatedAt: new Date().toISOString(), base, routeCount: routes.length, viewportWidths, checks, interactionChecks, pageErrors, consoleErrors, httpErrors, axePages, syntheticAccountUsed: true, adminAccessBypassed: false, ownerAdminBrowserFlow: 'not-run-until-owner-session-is-available' };
  await writeFile(`${outputDir}/route-qa.json`, `${JSON.stringify(report, null, 2)}\n`);
  const axeViolations = axePages.reduce((sum, item) => sum + item.violations.length, 0);
  const unexpectedHttpErrors = httpErrors.filter(item => !item.expected);
  console.log(JSON.stringify({ outputDir, routeCount: routes.length, routeChecks: checks.length, routeFailures: checks.filter(item => item.status !== 'PASS').length, interactionFailures: interactionChecks.filter(item => !item.pass).length, pageErrors: pageErrors.length, consoleErrors: consoleErrors.length, unexpectedHttpErrors: unexpectedHttpErrors.length, axeViolations, syntheticAccountUsed: true }));
  if (checks.some(item => item.status !== 'PASS') || interactionChecks.some(item => !item.pass) || pageErrors.length || consoleErrors.length || unexpectedHttpErrors.length || axeViolations) process.exitCode = 1;
} finally {
  await browser.close();
}
