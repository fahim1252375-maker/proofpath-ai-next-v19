import { createHash, randomBytes } from 'node:crypto';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import AxeBuilder from '@axe-core/playwright';
import { chromium, request } from 'playwright';

const base = process.env.DOCUMENT_INTELLIGENCE_BASE ?? 'http://127.0.0.1:4174';
const databaseUrl = process.env.DATABASE_URL;
const database = databaseUrl ? new URL(databaseUrl) : null;
const artifactDir = resolve(process.env.DOCUMENT_INTELLIGENCE_ARTIFACT_DIR ?? 'artifacts/v34/browser-document-intelligence-20261213-a');
if (!database || !['127.0.0.1', 'localhost', '::1'].includes(database.hostname) || database.pathname !== '/proofpath_test_institution_ops') throw new Error('Document Intelligence browser QA requires the loopback-only disposable test database.');
const origin = new URL(base);
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' || !origin.port) throw new Error('Document Intelligence QA may only use local loopback HTTP.');
try { await access(artifactDir); throw new Error(`Refusing to overwrite existing evidence at ${artifactDir}.`); } catch (error) { if (error instanceof Error && error.message.startsWith('Refusing')) throw error; }
await mkdir(artifactDir, { recursive: true });

const pool = new Pool({ connectionString: databaseUrl, max: 2 });
const browser = await chromium.launch({ headless: true });
const suffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
const summary = { schema: 'proofpath.document-intelligence-browser-smoke.v1', localOnly: true, syntheticOnly: true, status: 'FAIL', checks: [], viewports: [] };
let student, other, context, documentId = '', extractionId = '';

async function createStudent(label) {
  const api = await request.newContext({ baseURL: base });
  let response = await api.get('/api/auth/csrf');
  if (!response.ok()) throw new Error('CSRF initialization failed.');
  const token = (await response.json()).csrfToken;
  const email = `document-ocr-${label}-${suffix}@proofpath.invalid`;
  response = await api.post('/api/auth/register', { headers: { 'x-csrf-token': token }, data: { email, password: `Local-Document-QA-${randomBytes(18).toString('base64url')}-86!`, termsAccepted: true } });
  if (response.status() !== 201) throw new Error(`Synthetic Student registration failed (${response.status()}).`);
  const created = await response.json();
  response = await api.get('/api/auth/me');
  if (!response.ok() || (await response.json()).user.role !== 'student') throw new Error('The test session is not authenticated as a Student.');
  return { id: String(created.user.id), email, api, storageState: await api.storageState() };
}

try {
  const identity = await pool.query('SELECT current_database() AS name,count(*)::int AS migrations FROM schema_migrations');
  if (identity.rows[0].name !== database.pathname.slice(1) || identity.rows[0].migrations < 48) throw new Error('Expected disposable database migrated through 0048.');
  [student, other] = await Promise.all([createStudent('owner'), createStudent('other')]);
  const anonymous = await request.newContext({ baseURL: base });
  const deniedAnonymous = await anonymous.get('/api/documents');
  await anonymous.dispose();
  if (deniedAnonymous.status() !== 401) throw new Error(`Unauthenticated Document Vault access returned ${deniedAnonymous.status()}.`);

  context = await browser.newContext({ storageState: student.storageState, viewport: { width: 390, height: 900 } });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  await page.goto(`${base}/app/documents`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Document Vault.' }).waitFor({ state: 'visible', timeout: 10000 });
  const imageDataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 2200; canvas.height = 700;
    const context = canvas.getContext('2d'); if (!context) throw new Error('Canvas is unavailable.');
    context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000'; context.font = 'bold 112px Arial'; context.fillText('PROOFPATH OCR', 70, 235);
    context.font = 'bold 92px Arial'; context.fillText('SYNTHETIC TEST 41726', 70, 430);
    return canvas.toDataURL('image/png');
  });
  const png = Buffer.from(imageDataUrl.split(',')[1], 'base64');
  await page.locator('input[type=file]').setInputFiles({ name: 'synthetic-ocr-test.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: 'Upload securely' }).click();
  await page.getByRole('heading', { name: 'synthetic-ocr-test.png' }).waitFor({ state: 'visible', timeout: 10000 });
  const ownedList = await student.api.get('/api/documents');
  if (!ownedList.ok()) throw new Error(`Student could not load their private vault (${ownedList.status()}).`);
  const docs = (await ownedList.json()).documents;
  const document = docs.find(item => item.file_name === 'synthetic-ocr-test.png');
  if (!document) throw new Error('Uploaded synthetic document was not returned in the owner’s vault.');
  documentId = String(document.id);
  const stored = Buffer.from((await pool.query('SELECT content FROM student_documents WHERE id=$1', [documentId])).rows[0].content);
  if (createHash('sha256').update(stored).digest('hex') !== document.sha256) throw new Error('Stored document hash does not match the uploaded file.');
  if ((await other.api.get(`/api/documents/${documentId}`)).status() !== 404 || (await other.api.get(`/api/documents/${documentId}/download`)).status() !== 404) throw new Error('A second Student could access the private document.');

  const runButton = page.getByRole('button', { name: 'Run document analysis' });
  if (!await runButton.isDisabled()) throw new Error('OCR could run before the consent checkbox was selected.');
  await page.locator('.document-intelligence-consent input[type="checkbox"]').check();
  await runButton.click();
  const review = page.locator('.document-extraction-review');
  await review.getByText(/Needs your review/).waitFor({ state: 'visible', timeout: 20000 });
  const latestResponse = await student.api.get(`/api/documents/${documentId}`);
  if (!latestResponse.ok()) throw new Error('Owner could not read their extraction result.');
  let detail = await latestResponse.json();
  let extraction = detail.extractions[0];
  if (extraction.provider !== 'tesseract' || extraction.status !== 'needs_confirmation' || !String(extraction.fields.document_text ?? '').includes('PROOFPATH')) throw new Error(`Expected local OCR text requiring human review, received ${JSON.stringify({ provider: extraction.provider, status: extraction.status, extracted: Boolean(extraction.fields.document_text) })}.`);
  extractionId = String(extraction.id);
  if (extraction.provenance.sourceSha256 !== document.sha256 || extraction.provenance.temporaryFilesRemoved !== true || extraction.provenance.pages !== 1) throw new Error('OCR provenance is incomplete or does not match the source document.');
  await page.getByRole('button', { name: 'Save unconfirmed corrections' }).click();
  await page.getByRole('button', { name: 'I reviewed this text' }).click();
  detail = await (await student.api.get(`/api/documents/${documentId}`)).json();
  extraction = detail.extractions[0];
  if (extraction.status !== 'confirmed' || !extraction.confirmed_at) throw new Error('Human review state was not persisted.');
  const audit = await pool.query("SELECT count(*)::int AS count FROM audit_events WHERE actor_id=$1 AND target_id=$2 AND action IN ('student_document.analysis_requested','student_document.extraction_corrected')", [student.id, documentId]);
  if (audit.rows[0].count < 3) throw new Error('Consent, correction and review actions were not all audited.');

  page.once('dialog', dialog => void dialog.accept());
  const revokeResponsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === `/api/documents/${documentId}/extractions/${extractionId}/revoke`);
  await page.getByRole('button', { name: /Revoke & erase extracted data/ }).click();
  const revokeResponse = await revokeResponsePromise;
  if (!revokeResponse.ok()) throw new Error(`Consent revocation returned ${revokeResponse.status()}.`);
  await review.getByText(/Consent revoked · derived text erased/).waitFor({ state: 'visible', timeout: 10000 });
  detail = await (await student.api.get(`/api/documents/${documentId}`)).json();
  extraction = detail.extractions[0];
  if (extraction.status !== 'revoked' || Object.keys(extraction.fields).length !== 0 || extraction.confidence !== null || extraction.provenance.revoked !== true) throw new Error(`Revocation did not erase extracted text and confidence: ${JSON.stringify({ status: extraction.status, fieldsEmpty: Object.keys(extraction.fields ?? {}).length === 0, confidence: extraction.confidence, provenance: extraction.provenance })}.`);
  const replay = await student.api.patch(`/api/documents/${documentId}/extractions/${extractionId}`, { headers: { 'x-csrf-token': (await (await student.api.get('/api/auth/csrf')).json()).csrfToken }, data: { fields: { document_text: 'should not return' }, confirm: true } });
  if (replay.status() !== 404) throw new Error(`A revoked extraction could be modified (${replay.status()}).`);
  const revokeAudit = await pool.query("SELECT count(*)::int AS count FROM audit_events WHERE actor_id=$1 AND target_id=$2 AND action='student_document.consent_revoked'", [student.id, documentId]);
  if (revokeAudit.rows[0].count !== 1) throw new Error('Consent revocation was not written to the audit log.');

  const axe = await new AxeBuilder({ page }).include('.page-content').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  if (axe.violations.length) throw new Error(`Document Vault Axe violations: ${JSON.stringify(axe.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) })))}.`);
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const measurement = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    summary.viewports.push({ ...measurement, noHorizontalOverflow: measurement.scrollWidth <= measurement.width });
  }
  if (summary.viewports.some(item => !item.noHorizontalOverflow)) throw new Error(`Document Vault has horizontal overflow: ${JSON.stringify(summary.viewports)}.`);
  await page.setViewportSize({ width: 390, height: 900 }); await page.screenshot({ path: resolve(artifactDir, 'document-vault-390.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 }); await page.screenshot({ path: resolve(artifactDir, 'document-vault-1440.png'), fullPage: true });
  if (runtimeErrors.length) throw new Error(`Browser runtime errors: ${JSON.stringify(runtimeErrors)}.`);
  summary.checks.push({ name: 'unauthenticated requests and cross-Student document reads are denied', pass: true });
  summary.checks.push({ name: 'explicit consent gates local Tesseract OCR and persisted provenance matches the file hash', pass: true, provider: extraction.provider, status: extraction.status, pages: extraction.provenance.pages });
  summary.checks.push({ name: 'student can save a human review and revoke consent, erasing derived text', pass: true });
  summary.checks.push({ name: 'tagged Axe accessibility scan', pass: true, violations: axe.violations.length });
  summary.checks.push({ name: 'six responsive widths have no horizontal overflow', pass: true, viewports: summary.viewports });
  summary.checks.push({ name: 'no browser runtime errors', pass: true, errors: runtimeErrors.length });
  summary.status = 'PASS';
} catch (error) {
  summary.error = error instanceof Error ? error.message : String(error);
} finally {
  await context?.close().catch(() => undefined);
  await browser.close();
  await Promise.all([student?.api?.dispose(), other?.api?.dispose()].filter(Boolean));
  const ids = [student?.id, other?.id].filter(Boolean);
  if (ids.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
  const residual = await pool.query('SELECT (SELECT count(*)::int FROM users WHERE id=ANY($1::uuid[])) users,(SELECT count(*)::int FROM student_documents WHERE user_id=ANY($1::uuid[])) documents,(SELECT count(*)::int FROM document_extractions WHERE user_id=ANY($1::uuid[])) extractions', [ids.length ? ids : ['00000000-0000-0000-0000-000000000000']]);
  summary.cleanup = { verified: Object.values(residual.rows[0]).every(value => value === 0), ...residual.rows[0] };
  await pool.end();
  await writeFile(resolve(artifactDir, 'document-intelligence-browser-smoke.json'), `${JSON.stringify(summary, null, 2)}\n`);
}
console.log(JSON.stringify({ status: summary.status, checks: summary.checks, error: summary.error ?? null, viewports: summary.viewports, cleanup: summary.cleanup, artifact: artifactDir }, null, 2));
if (summary.status !== 'PASS' || summary.cleanup?.verified !== true) process.exitCode = 1;
