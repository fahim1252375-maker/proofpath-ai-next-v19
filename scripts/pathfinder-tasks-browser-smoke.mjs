import { createHash, randomBytes } from 'node:crypto';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { Pool } from 'pg';
import { chromium, request } from 'playwright';

const base = process.env.PATHFINDER_TASKS_BASE ?? 'http://127.0.0.1:4185';
const databaseUrl = process.env.DATABASE_URL;
const database = databaseUrl ? new URL(databaseUrl) : null;
const artifactDir = resolve(process.env.PATHFINDER_TASKS_ARTIFACT_DIR ?? 'artifacts/v33/browser-pathfinder-tasks-20261213-a');
const origin = new URL(base);
if (!database || !['127.0.0.1', 'localhost', '::1'].includes(database.hostname) || !database.pathname.includes('proofpath_test_pathfinder_browser')) {
  throw new Error('Pathfinder browser QA requires the isolated loopback proofpath_test_pathfinder_browser database.');
}
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' || !origin.port) throw new Error('Pathfinder browser QA may only use a local loopback HTTP app.');
try { await access(artifactDir); throw new Error(`Refusing to overwrite existing evidence at ${artifactDir}.`); }
catch (error) { if (error instanceof Error && error.message.startsWith('Refusing')) throw error; }
await mkdir(artifactDir, { recursive: true });

const pool = new Pool({ connectionString: databaseUrl, max: 2 });
const browser = await chromium.launch({ headless: true });
const suffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
const summary = { schema: 'proofpath.pathfinder-stage-tasks-browser-smoke.v1', localOnly: true, syntheticOnly: true, status: 'FAIL', checks: [] };
let student;
let pageContext;

try {
  const identity = await pool.query('SELECT current_database() AS name,count(*)::int AS migrations FROM schema_migrations');
  if (identity.rows[0].name !== database.pathname.slice(1) || identity.rows[0].migrations < 45) throw new Error('Expected isolated Pathfinder browser database with all current migrations.');

  const api = await request.newContext({ baseURL: base });
  const csrf = await api.get('/api/auth/csrf');
  if (!csrf.ok()) throw new Error(`CSRF initialization failed (${csrf.status()}).`);
  const csrfToken = (await csrf.json()).csrfToken;
  const registered = await api.post('/api/auth/register', {
    headers: { 'x-csrf-token': csrfToken },
    data: { email: `pathfinder-browser-${suffix}@proofpath.invalid`, password: `Local-QA-${randomBytes(18).toString('base64url')}-71!`, termsAccepted: true },
  });
  if (registered.status() !== 201) throw new Error(`Synthetic Student registration failed (${registered.status()}).`);
  student = { id: String((await registered.json()).user.id), api };
  const vaultContent = Buffer.from('Synthetic private vault attachment for Pathfinder browser QA.');
  await pool.query(
    `INSERT INTO student_documents(user_id,file_name,category,mime_type,size_bytes,sha256,content)
     VALUES($1,'synthetic-pathfinder-evidence.txt','other','text/plain',$2,$3,$4)`,
    [student.id, vaultContent.length, createHash('sha256').update(vaultContent).digest('hex'), vaultContent],
  );
  const identityResponse = await api.get('/api/auth/me');
  if (!identityResponse.ok() || (await identityResponse.json()).user.role !== 'student') throw new Error('Browser session is not authenticated as a Student.');
  const refreshedCsrf = await api.get('/api/auth/csrf');
  if (!refreshedCsrf.ok()) throw new Error('Authenticated CSRF initialization failed.');
  student.csrfToken = (await refreshedCsrf.json()).csrfToken;

  pageContext = await browser.newContext({ storageState: await api.storageState(), viewport: { width: 390, height: 900 } });
  const page = await pageContext.newPage();
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  await page.goto(`${base}/app/pathfinder`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Stage tasks' }).waitFor({ state: 'visible', timeout: 10000 });

  const firstTitle = `Synthetic first-stage task ${suffix}`;
  const dueTomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const firstForm = page.locator('.pathfinder-task-form');
  await firstForm.getByLabel('Task title').fill(firstTitle);
  await firstForm.getByLabel('Details').fill('Synthetic browser-only task.');
  await firstForm.getByLabel('Priority').selectOption('high');
  await firstForm.getByLabel('Due date').fill(dueTomorrow);
  await firstForm.locator('details').getByText('Add evidence (optional)').click();
  await firstForm.getByLabel('Reference title').fill('Synthetic student reference');
  await firstForm.getByLabel('HTTPS URL').fill('https://example.invalid/student-reference');
  await firstForm.getByRole('button', { name: 'Save task' }).click();
  const firstCard = page.locator('.pathfinder-task-card').filter({ hasText: firstTitle });
  await firstCard.waitFor({ state: 'visible', timeout: 10000 });
  if (!(await firstCard.innerText()).includes('student-provided')) throw new Error('The saved evidence reference was not labelled as student-provided.');
  await firstCard.getByRole('button', { name: 'Edit details' }).click();
  const editForm = firstCard.locator('.pathfinder-task-edit-form');
  await editForm.getByLabel('Edit details').fill('Corrected synthetic browser-only task.');
  await editForm.locator('details').getByText('Edit evidence source').click();
  await editForm.getByLabel('Private Document Vault file').selectOption({ label: 'synthetic-pathfinder-evidence.txt · other' });
  await editForm.getByRole('button', { name: 'Save task changes' }).click();
  await firstCard.getByText('Corrected synthetic browser-only task.', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  await firstCard.getByText('synthetic-pathfinder-evidence.txt', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  if (!(await firstCard.innerText()).includes('private Document Vault file')) throw new Error('The attached file was not clearly labelled as a private vault item.');
  const attachedResponse = await api.get('/api/pathfinder/tasks');
  const attachedTask = (await attachedResponse.json()).tasks.find(task => task.title === firstTitle);
  if (!attachedTask?.evidence_document || attachedTask.evidence_document.file_name !== 'synthetic-pathfinder-evidence.txt' || Object.hasOwn(attachedTask.evidence_document, 'content')) throw new Error('The task did not return only its own private file metadata.');
  summary.checks.push({ name: 'create, correct and link a private vault file without exposing its bytes', pass: true });

  await page.locator('.atlas-stage-list-body button').filter({ hasText: 'Select education level' }).click();
  await page.locator('.pathfinder-task-form h4', { hasText: 'Add a task to Select education level' }).waitFor({ state: 'visible', timeout: 10000 });
  const secondTitle = `Synthetic dependent-stage task ${suffix}`;
  const secondForm = page.locator('.pathfinder-task-form');
  await secondForm.getByLabel('Task title').fill(secondTitle);
  await secondForm.getByLabel('Due date').fill(dueTomorrow);
  const prerequisite = secondForm.locator('.pathfinder-task-prerequisites input[type="checkbox"]');
  if (await prerequisite.count() !== 1) throw new Error('Expected the prior-stage task as the only prerequisite choice.');
  await prerequisite.check();
  await secondForm.getByRole('button', { name: 'Save task' }).click();
  const secondCard = page.locator('.pathfinder-task-card').filter({ hasText: secondTitle });
  await secondCard.waitFor({ state: 'visible', timeout: 10000 });
  if (!(await secondCard.innerText()).includes('Complete prerequisites to unlock this task.')) throw new Error('The dependent task did not show its locked state.');
  if (await secondCard.getByRole('button', { name: 'Start task' }).count()) throw new Error('The dependent task exposed an action before prerequisite completion.');
  const secondRecord = await api.get('/api/pathfinder/tasks');
  const secondTask = (await secondRecord.json()).tasks.find(task => task.title === secondTitle);
  if (!secondTask || secondTask.prerequisites.length !== 1 || secondTask.is_available) throw new Error('The dependent task relationship did not persist correctly.');
  const rejectedUpdate = await api.patch(`/api/pathfinder/tasks/${secondTask.id}`, { headers: { 'x-csrf-token': student.csrfToken }, data: { status: 'in_progress' } });
  if (rejectedUpdate.status() !== 400) throw new Error(`API did not enforce unmet prerequisites (HTTP ${rejectedUpdate.status()}).`);
  summary.checks.push({ name: 'persist prerequisite relationship and block dependent task in UI and API', pass: true });

  await page.locator('.atlas-stage-list-body button').filter({ hasText: 'Discover goals & destinations' }).click();
  await firstCard.getByRole('button', { name: 'Start task' }).click();
  await firstCard.getByRole('button', { name: 'Mark complete' }).waitFor({ state: 'visible', timeout: 10000 });
  await firstCard.getByRole('button', { name: 'Mark complete' }).click();
  await firstCard.getByText('Completed', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  await firstCard.getByRole('button', { name: /History/ }).click();
  await firstCard.getByText('task updated', { exact: true }).first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.atlas-stage-list-body button').filter({ hasText: 'Select education level' }).click();
  await secondCard.getByRole('button', { name: 'Start task' }).waitFor({ state: 'visible', timeout: 10000 });
  if (await secondCard.getByRole('button', { name: 'Start task' }).isDisabled()) throw new Error('The dependent task remained locked after the prerequisite was completed.');
  await secondCard.getByRole('button', { name: 'Start task' }).click();
  await secondCard.getByText('In progress', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
  summary.checks.push({ name: 'append task status history and unlock the dependent action after completion', pass: true });

  const [calendar] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download dated tasks as a calendar file' }).click()]);
  const calendarPath = await calendar.path();
  if (!calendarPath) throw new Error('Calendar export was not saved by the browser.');
  const calendarText = await (await import('node:fs/promises')).readFile(calendarPath, 'utf8');
  if (!calendarText.includes(firstTitle) || !calendarText.includes(secondTitle) || !calendarText.includes('BEGIN:VTODO')) throw new Error('The iCalendar download omitted the dated synthetic tasks.');
  summary.checks.push({ name: 'download dated tasks as iCalendar VTODO entries', pass: true });

  const savedPreferences = await api.put('/api/profiles/preferences', { headers: { 'x-csrf-token': student.csrfToken }, data: { reminderDays: [1], timezone: 'UTC', locale: 'en', emailNotifications: false } });
  if (!savedPreferences.ok()) throw new Error(`Student reminder preference update failed (${savedPreferences.status()}).`);
  const deadlineAlerts = await api.put('/api/profiles/preferences/alerts', { headers: { 'x-csrf-token': student.csrfToken }, data: { deadlineAlerts: true } });
  if (!deadlineAlerts.ok()) throw new Error(`Student deadline alert setting failed (${deadlineAlerts.status()}).`);
  await page.goto(`${base}/app/intelligence`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Check for new alerts' }).click();
  const pathfinderReminder = page.locator('.list-row').filter({ hasText: 'Pathfinder task reminder' }).filter({ hasText: secondTitle });
  await pathfinderReminder.waitFor({ state: 'visible', timeout: 10000 });
  const alertAxe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  if (alertAxe.violations.length) throw new Error(`Pathfinder reminder accessibility violations: ${JSON.stringify(alertAxe.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => ({ target: node.target, html: node.html, failureSummary: node.failureSummary })) })))}`);
  summary.checks.push({ name: 'student-triggered Pathfinder due reminder respects preferences and appears privately in-app', accessibilityViolations: alertAxe.violations.length, pass: true });
  await page.goto(`${base}/app/pathfinder`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Stage tasks' }).waitFor({ state: 'visible', timeout: 10000 });

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  if (axe.violations.length) {
    const violations = axe.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => node.target) }));
    throw new Error(`Pathfinder accessibility violations: ${JSON.stringify(violations)}`);
  }
  const sizes = [];
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const size = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    sizes.push({ ...size, noHorizontalOverflow: size.scrollWidth <= size.width });
  }
  if (sizes.some(size => !size.noHorizontalOverflow)) throw new Error(`Pathfinder page overflows at a tested viewport: ${JSON.stringify(sizes)}`);
  summary.checks.push({ name: 'WCAG 2.1 AA tagged Axe scan and responsive viewport checks', violations: axe.violations.length, sizes, pass: true });
  if (runtimeErrors.length) throw new Error(`Browser runtime errors: ${JSON.stringify(runtimeErrors)}`);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.screenshot({ path: resolve(artifactDir, 'pathfinder-tasks-390.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: resolve(artifactDir, 'pathfinder-tasks-1440.png'), fullPage: true });
  summary.browserErrors = runtimeErrors;
  summary.accessibilityViolations = axe.violations.length;
  summary.status = 'PASS';
  await pageContext.close();
} finally {
  await pageContext?.close().catch(() => undefined);
  await browser.close();
  if (student?.api) {
    const removed = await student.api.delete('/api/account', { headers: { 'x-csrf-token': student.csrfToken } }).catch(() => null);
    if (!removed?.ok()) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT set_config('proofpath.task_history_cascade','on',true)");
        await client.query('DELETE FROM users WHERE id=$1', [student.id]);
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    }
    await student.api.dispose();
  }
  if (student?.id) {
    const residual = await pool.query('SELECT (SELECT count(*)::int FROM users WHERE id=$1) AS accounts,(SELECT count(*)::int FROM student_documents WHERE user_id=$1) AS documents,(SELECT count(*)::int FROM pathfinder_task_documents WHERE user_id=$1) AS attachments', [student.id]);
    summary.cleanup = { verified: Number(residual.rows[0].accounts) === 0 && Number(residual.rows[0].documents) === 0 && Number(residual.rows[0].attachments) === 0, ...residual.rows[0] };
    if (!summary.cleanup.verified) throw new Error('Synthetic Student account remained after browser QA cleanup.');
  }
  await pool.end();
}

await writeFile(resolve(artifactDir, 'pathfinder-tasks-browser-smoke.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ status: summary.status, checks: summary.checks.length, artifact: artifactDir }, null, 2));
if (summary.status !== 'PASS') process.exitCode = 1;
