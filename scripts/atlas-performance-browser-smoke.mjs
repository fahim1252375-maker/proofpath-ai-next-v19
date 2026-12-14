import { randomBytes } from 'node:crypto';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import AxeBuilder from '@axe-core/playwright';
import { chromium, request } from 'playwright';

const base = process.env.ATLAS_PERFORMANCE_BASE ?? 'http://127.0.0.1:4174';
const databaseUrl = process.env.DATABASE_URL;
const database = databaseUrl ? new URL(databaseUrl) : null;
const artifactDir = resolve(process.env.ATLAS_PERFORMANCE_ARTIFACT_DIR ?? 'artifacts/v34/browser-atlas-performance-20261213-a');
if (!database || !['127.0.0.1', 'localhost', '::1'].includes(database.hostname) || database.pathname !== '/proofpath_test_institution_ops') throw new Error('Atlas browser QA requires the loopback-only disposable test database.');
const origin = new URL(base);
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' || !origin.port) throw new Error('Atlas QA may only use local loopback HTTP.');
try { await access(artifactDir); throw new Error(`Refusing to overwrite existing evidence at ${artifactDir}.`); } catch (error) { if (error instanceof Error && error.message.startsWith('Refusing')) throw error; }
await mkdir(artifactDir, { recursive: true });

const pool = new Pool({ connectionString: databaseUrl, max: 2 });
const browser = await chromium.launch({ headless: true });
const suffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
const summary = { schema: 'proofpath.atlas-performance-browser-smoke.v1', localOnly: true, syntheticOnly: true, status: 'FAIL', checks: [], viewports: [] };
let student, context, reducedPage, normalContext, normalPage;

async function createStudent() {
  const api = await request.newContext({ baseURL: base });
  let response = await api.get('/api/auth/csrf');
  if (!response.ok()) throw new Error('CSRF initialization failed.');
  const token = (await response.json()).csrfToken;
  const email = `atlas-qa-${suffix}@proofpath.invalid`;
  response = await api.post('/api/auth/register', { headers: { 'x-csrf-token': token }, data: { email, password: `Local-Atlas-QA-${randomBytes(18).toString('base64url')}-58!`, termsAccepted: true } });
  if (response.status() !== 201) throw new Error(`Synthetic Student registration failed (${response.status()}).`);
  const created = await response.json();
  response = await api.get('/api/auth/me');
  if (!response.ok() || (await response.json()).user.role !== 'student') throw new Error('The test session is not authenticated as a Student.');
  return { id: String(created.user.id), api, storageState: await api.storageState() };
}

async function installFrameCounter(page) {
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window);
    (window).proofpathFrameCount = 0;
    window.requestAnimationFrame = callback => {
      (window).proofpathFrameCount++;
      return original(callback);
    };
  });
}

try {
  const identity = await pool.query('SELECT current_database() AS name,count(*)::int AS migrations FROM schema_migrations');
  if (identity.rows[0].name !== database.pathname.slice(1) || identity.rows[0].migrations < 48) throw new Error('Expected disposable database migrated through 0048.');
  student = await createStudent();
  context = await browser.newContext({ storageState: student.storageState, viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
  reducedPage = await context.newPage();
  const runtimeErrors = [];
  const heavyRequests = [];
  reducedPage.on('pageerror', error => runtimeErrors.push(error.message));
  reducedPage.on('request', req => { if (/\/(?:OrbitalAtlasScene(?:-[^/]+)?\.js|three(?:\.module)?(?:-[^/]+)?\.js|node_modules\/\.vite\/deps\/three\.js)(?:\?|$)/i.test(req.url())) heavyRequests.push(req.url()); });
  await installFrameCounter(reducedPage);
  await reducedPage.goto(`${base}/app/pathfinder`, { waitUntil: 'domcontentloaded' });
  await reducedPage.getByRole('heading', { name: 'Stage tasks' }).waitFor({ state: 'visible', timeout: 10000 });
  if (heavyRequests.length) throw new Error('The Three.js chunk loaded before the atlas was opened.');
  await reducedPage.goto(`${base}/app/atlas`, { waitUntil: 'domcontentloaded' });
  await reducedPage.getByRole('heading', { name: 'Explore study destinations.' }).waitFor({ state: 'visible', timeout: 10000 });
  const illustration = reducedPage.locator('.atlas-public-globe-stage');
  await illustration.waitFor({ state: 'visible', timeout: 10000 });
  await illustration.scrollIntoViewIfNeeded();
  const reducedMatches = await reducedPage.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (!reducedMatches) throw new Error('The browser did not enable reduced-motion preference.');
  await reducedPage.waitForFunction(() => Boolean(document.querySelector('.atlas-public-globe-stage canvas')) || performance.getEntriesByType('resource').some(item => /OrbitalAtlasScene(?:-[^/]+)?\.js|three(?:\.module)?(?:-[^/]+)?\.js|node_modules\/\.vite\/deps\/three\.js/i.test(item.name)), undefined, { timeout: 20000 });
  const rafStart = await reducedPage.evaluate(() => (window).proofpathFrameCount);
  await reducedPage.waitForTimeout(1500);
  const reducedFrameDelta = await reducedPage.evaluate(start => (window).proofpathFrameCount - start, rafStart);
  if (reducedFrameDelta > 10) throw new Error(`Reduced-motion globe scheduled ${reducedFrameDelta} animation frames after initial render.`);
  if (!heavyRequests.length) throw new Error('The atlas did not request its deferred Three.js module after entering the viewport.');

  const axe = await new AxeBuilder({ page: reducedPage }).include('.page-content').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  if (axe.violations.length) throw new Error(`Atlas Axe violations: ${JSON.stringify(axe.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) })))}.`);
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await reducedPage.setViewportSize({ width, height: 900 });
    const size = await reducedPage.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    summary.viewports.push({ ...size, noHorizontalOverflow: size.scrollWidth <= size.width });
  }
  if (summary.viewports.some(item => !item.noHorizontalOverflow)) throw new Error(`Atlas has horizontal overflow: ${JSON.stringify(summary.viewports)}.`);
  await reducedPage.setViewportSize({ width: 390, height: 900 }); await reducedPage.screenshot({ path: resolve(artifactDir, 'atlas-reduced-motion-390.png'), fullPage: true });
  await reducedPage.setViewportSize({ width: 1440, height: 900 }); await reducedPage.screenshot({ path: resolve(artifactDir, 'atlas-reduced-motion-1440.png'), fullPage: true });

  normalContext = await browser.newContext({ storageState: student.storageState, viewport: { width: 390, height: 900 }, reducedMotion: 'no-preference' });
  normalPage = await normalContext.newPage();
  await installFrameCounter(normalPage);
  await normalPage.goto(`${base}/app/atlas`, { waitUntil: 'domcontentloaded' });
  const normalIllustration = normalPage.locator('.atlas-public-globe-stage');
  await normalIllustration.waitFor({ state: 'visible', timeout: 10000 });
  await normalIllustration.scrollIntoViewIfNeeded();
  await normalPage.waitForFunction(() => Boolean(document.querySelector('.atlas-public-globe-stage canvas')) || performance.getEntriesByType('resource').some(item => /three(?:\.module)?(?:-[^/]+)?\.js|node_modules\/\.vite\/deps\/three\.js/i.test(item.name)), undefined, { timeout: 20000 });
  await normalPage.waitForTimeout(750);
  const normalFrameDelta = await normalPage.evaluate(() => (window).proofpathFrameCount);
  const ready = await normalIllustration.getAttribute('data-webgl-ready');
  if (ready === 'true' && normalFrameDelta < 10) throw new Error('The non-reduced-motion globe did not animate while visible.');
  await normalPage.setViewportSize({ width: 390, height: 100 });
  await normalPage.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await normalPage.waitForFunction(() => { const rect = document.querySelector('.atlas-public-globe-stage .hero-atlas-scene')?.getBoundingClientRect(); return Boolean(rect && (rect.bottom <= 0 || rect.top >= innerHeight)); }, undefined, { timeout: 5000 });
  const hiddenFrameStart = await normalPage.evaluate(() => (window).proofpathFrameCount);
  await normalPage.waitForTimeout(750);
  const hiddenFrameDelta = await normalPage.evaluate(start => (window).proofpathFrameCount - start, hiddenFrameStart);
  if (ready === 'true' && hiddenFrameDelta > 4) throw new Error(`The offscreen globe continued scheduling frames (${hiddenFrameDelta}).`);
  if (runtimeErrors.length) throw new Error(`Browser runtime errors: ${JSON.stringify(runtimeErrors)}.`);

  summary.checks.push({ name: 'Three.js is deferred until the atlas route is opened', pass: true });
  summary.checks.push({ name: 'accessible globe label and reduced-motion one-shot rendering', pass: true, reducedMotionFramesAfterInitialRender: reducedFrameDelta });
  summary.checks.push({ name: 'visible normal-motion animation and offscreen frame suspension', pass: true, visibleFrames: normalFrameDelta, offscreenFrames: hiddenFrameDelta, webglReady: ready === 'true' });
  summary.checks.push({ name: 'tagged Axe accessibility scan', pass: true, violations: axe.violations.length });
  summary.checks.push({ name: 'six responsive widths have no horizontal overflow', pass: true, viewports: summary.viewports });
  summary.checks.push({ name: 'no browser runtime errors', pass: true, errors: runtimeErrors.length });
  summary.status = 'PASS';
} catch (error) {
  summary.error = error instanceof Error ? error.message : String(error);
} finally {
  await context?.close().catch(() => undefined); await normalContext?.close().catch(() => undefined); await browser.close();
  await student?.api?.dispose();
  const ids = [student?.id].filter(Boolean);
  if (ids.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
  const residual = await pool.query('SELECT (SELECT count(*)::int FROM users WHERE id=ANY($1::uuid[])) users,(SELECT count(*)::int FROM sessions WHERE user_id=ANY($1::uuid[])) sessions', [ids.length ? ids : ['00000000-0000-0000-0000-000000000000']]);
  summary.cleanup = { verified: Object.values(residual.rows[0]).every(value => value === 0), ...residual.rows[0] };
  await pool.end();
  await writeFile(resolve(artifactDir, 'atlas-performance-browser-smoke.json'), `${JSON.stringify(summary, null, 2)}\n`);
}
console.log(JSON.stringify({ status: summary.status, checks: summary.checks, error: summary.error ?? null, viewports: summary.viewports, cleanup: summary.cleanup, artifact: artifactDir }, null, 2));
if (summary.status !== 'PASS' || summary.cleanup?.verified !== true) process.exitCode = 1;
