import 'dotenv/config';
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app = createApp();
const stamp = Date.now();
const emailA = `pathfinder-tasks-a-${stamp}@proofpath.invalid`;
const emailB = `pathfinder-tasks-b-${stamp}@proofpath.invalid`;
const password = 'Local-Pathfinder-Task-Password-85';
const owner = request.agent(app);
const other = request.agent(app);
let userA = '';
let userB = '';
let privateDocumentA = '';

async function csrf(agent: typeof owner) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return response.body.csrfToken as string;
}

async function withCsrf<T>(agent: typeof owner, action: (token: string) => Promise<T>): Promise<T> {
  const token = await csrf(agent);
  return action(token);
}

async function register(agent: typeof owner, email: string) {
  const response = await withCsrf(agent, token => agent.post('/api/auth/register').set('x-csrf-token', token).send({ email, password, termsAccepted: true }));
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return String(response.body.user.id);
}

beforeAll(async () => {
  await pool.query('SELECT 1');
  userA = await register(owner, emailA);
  userB = await register(other, emailB);
  const content = Buffer.from('Synthetic private vault document for Pathfinder tests.');
  const document = await pool.query(
    `INSERT INTO student_documents(user_id,file_name,category,mime_type,size_bytes,sha256,content)
     VALUES($1,'pathfinder-private-evidence.txt','other','text/plain',$2,$3,$4) RETURNING id`,
    [userA, content.length, createHash('sha256').update(content).digest('hex'), content],
  );
  privateDocumentA = String(document.rows[0].id);
});

afterAll(async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('proofpath.task_history_cascade','on',true)");
    await client.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[userA, userB].filter(Boolean)]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await closeDatabase();
  }
});

describe('account-scoped Pathfinder stage tasks', () => {
  it('enforces prerequisites, recalculates stage status, and preserves append-only task history', async () => {
    expect((await request(app).get('/api/pathfinder/tasks')).status).toBe(401);
    expect((await owner.get('/api/pathfinder/tasks')).body.tasks).toEqual([]);

    const firstCreated = await owner.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(owner)).send({
      stageKey: 'pathfinder.stage.01', title: 'Confirm study direction', description: 'List the subject choices to research.',
      priority: 'high', dueDate: '2027-01-15', evidenceTitle: 'Personal research note', evidenceUrl: 'https://example.org/path?utm_source=test#section',
    });
    expect(firstCreated.status, JSON.stringify(firstCreated.body)).toBe(201);
    const prerequisiteId = firstCreated.body.task.id as string;
    expect(firstCreated.body.task).toMatchObject({ status: 'not_started', priority: 'high', evidence_url: 'https://example.org/path', is_available: true });
    expect(firstCreated.body.stageStatus).toBe('not_started');

    const secondCreated = await owner.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(owner)).send({
      stageKey: 'pathfinder.stage.02', title: 'Select education level', dependsOnTaskIds: [prerequisiteId],
    });
    expect(secondCreated.status).toBe(201);
    const dependentId = secondCreated.body.task.id as string;
    expect(secondCreated.body.task.is_available).toBe(false);
    expect((await owner.patch(`/api/pathfinder/tasks/${dependentId}`).set('x-csrf-token', await csrf(owner)).send({ status: 'in_progress' })).status).toBe(400);

    const completedFirst = await owner.patch(`/api/pathfinder/tasks/${prerequisiteId}`).set('x-csrf-token', await csrf(owner)).send({ status: 'completed' });
    expect(completedFirst.status).toBe(200);
    expect(completedFirst.body.stageStatus).toBe('completed');
    const available = await owner.get('/api/pathfinder/tasks?stageKey=pathfinder.stage.02');
    expect(available.body.tasks[0]).toMatchObject({ id: dependentId, is_available: true, prerequisites: [{ id: prerequisiteId, status: 'completed' }] });

    const startedSecond = await owner.patch(`/api/pathfinder/tasks/${dependentId}`).set('x-csrf-token', await csrf(owner)).send({ status: 'in_progress' });
    expect(startedSecond.body.stageStatus).toBe('in_progress');
    const completedSecond = await owner.patch(`/api/pathfinder/tasks/${dependentId}`).set('x-csrf-token', await csrf(owner)).send({ status: 'completed' });
    expect(completedSecond.body.stageStatus).toBe('completed');
    expect((await owner.patch(`/api/pathfinder/tasks/${prerequisiteId}`).set('x-csrf-token', await csrf(owner)).send({ status: 'in_progress' })).status).toBe(400);

    const reopenedSecond = await owner.patch(`/api/pathfinder/tasks/${dependentId}`).set('x-csrf-token', await csrf(owner)).send({ status: 'in_progress' });
    expect(reopenedSecond.status).toBe(200);
    const resetSecond = await owner.patch(`/api/pathfinder/tasks/${dependentId}`).set('x-csrf-token', await csrf(owner)).send({ status: 'not_started' });
    expect(resetSecond.body.stageStatus).toBe('not_started');
    const reopenedFirst = await owner.patch(`/api/pathfinder/tasks/${prerequisiteId}`).set('x-csrf-token', await csrf(owner)).send({ status: 'in_progress' });
    expect(reopenedFirst.body.stageStatus).toBe('in_progress');
    const cancelledFirst = await owner.patch(`/api/pathfinder/tasks/${prerequisiteId}`).set('x-csrf-token', await csrf(owner)).send({ status: 'cancelled' });
    expect(cancelledFirst.body.stageStatus).toBe('not_started');
    const milestones = await owner.get('/api/pathfinder/milestones');
    expect(milestones.body.milestones).toEqual(expect.arrayContaining([
      expect.objectContaining({ milestone_key: 'pathfinder.stage.01', status: 'not_started' }),
      expect.objectContaining({ milestone_key: 'pathfinder.stage.02', status: 'not_started' }),
    ]));
    expect((await owner.get('/api/pathfinder/tasks?stageKey=pathfinder.stage.02')).body.tasks[0].is_available).toBe(false);

    const history = await owner.get(`/api/pathfinder/tasks/${prerequisiteId}/events`);
    expect(history.status).toBe(200);
    expect(history.body.events.map((event: { event_type: string }) => event.event_type)).toEqual(['task.created', 'task.updated', 'task.updated', 'task.updated']);
    expect(history.body.events.map((event: { to_status: string | null }) => event.to_status)).toEqual(['not_started', 'completed', 'in_progress', 'cancelled']);
    await expect(pool.query("UPDATE pathfinder_task_events SET event_type='task.created' WHERE task_id=$1", [prerequisiteId])).rejects.toThrow(/append-only/i);

    expect((await other.get('/api/pathfinder/tasks')).body.tasks).toEqual([]);
    expect((await other.get(`/api/pathfinder/tasks/${prerequisiteId}/events`)).status).toBe(404);
    expect((await other.patch(`/api/pathfinder/tasks/${prerequisiteId}`).set('x-csrf-token', await csrf(other)).send({ title: 'Stolen task edit' })).status).toBe(404);
  });

  it('links only same-account private vault metadata and exports the relationship without exposing file bytes', async () => {
    const ownerDocuments = await owner.get('/api/pathfinder/tasks/documents');
    expect(ownerDocuments.status).toBe(200);
    expect(ownerDocuments.body.documents).toEqual([expect.objectContaining({ id: privateDocumentA, file_name: 'pathfinder-private-evidence.txt', category: 'other' })]);
    expect(JSON.stringify(ownerDocuments.body)).not.toContain('content');
    expect((await other.get('/api/pathfinder/tasks/documents')).body.documents).toEqual([]);

    const task = await owner.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(owner)).send({
      stageKey: 'pathfinder.stage.03', title: 'Organize private application evidence', evidenceDocumentId: privateDocumentA,
    });
    expect(task.status, JSON.stringify(task.body)).toBe(201);
    const taskId = String(task.body.task.id);
    expect(task.body.task.evidence_document).toMatchObject({ id: privateDocumentA, file_name: 'pathfinder-private-evidence.txt' });
    expect(task.body.task.evidence_document).not.toHaveProperty('content');
    const otherContent = Buffer.from('Second account private file for composite foreign-key test.');
    const otherDocument = await pool.query(
      `INSERT INTO student_documents(user_id,file_name,category,mime_type,size_bytes,sha256,content)
       VALUES($1,'other-account-private-file.txt','other','text/plain',$2,$3,$4) RETURNING id`,
      [userB, otherContent.length, createHash('sha256').update(otherContent).digest('hex'), otherContent],
    );
    const unattachedTask = await owner.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(owner)).send({
      stageKey: 'pathfinder.stage.03', title: 'Check database ownership constraint',
    });
    expect(unattachedTask.status).toBe(201);
    await expect(pool.query(
      'INSERT INTO pathfinder_task_documents(user_id,task_id,document_id) VALUES($1,$2,$3)',
      [userA, unattachedTask.body.task.id, otherDocument.rows[0].id],
    )).rejects.toMatchObject({ code: '23503' });

    const crossAccount = await other.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(other)).send({
      stageKey: 'pathfinder.stage.03', title: 'Try a foreign private file', evidenceDocumentId: privateDocumentA,
    });
    expect(crossAccount.status).toBe(400);
    const mixedEvidence = await owner.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(owner)).send({
      stageKey: 'pathfinder.stage.03', title: 'Reject mixed evidence', evidenceDocumentId: privateDocumentA, evidenceTitle: 'External source', evidenceUrl: 'https://example.org/source',
    });
    expect(mixedEvidence.status).toBe(400);

    const exported = await owner.get('/api/account/export');
    expect(exported.status).toBe(200);
    expect(exported.body.pathfinderTaskDocuments).toEqual([expect.objectContaining({ task_id: taskId, document_id: privateDocumentA, file_name: 'pathfinder-private-evidence.txt' })]);
    expect(JSON.stringify(exported.body.pathfinderTaskDocuments)).not.toContain('content');

    const switchedToUrl = await owner.patch(`/api/pathfinder/tasks/${taskId}`).set('x-csrf-token', await csrf(owner)).send({ evidenceTitle: 'Student supplied source', evidenceUrl: 'https://example.org/pathfinder-source' });
    expect(switchedToUrl.status).toBe(200);
    let saved = await owner.get('/api/pathfinder/tasks?stageKey=pathfinder.stage.03');
    expect(saved.body.tasks[0]).toMatchObject({ id: taskId, evidence_document: null, evidence_url: 'https://example.org/pathfinder-source' });

    const restoredDocument = await owner.patch(`/api/pathfinder/tasks/${taskId}`).set('x-csrf-token', await csrf(owner)).send({ evidenceDocumentId: privateDocumentA });
    expect(restoredDocument.status).toBe(200);
    saved = await owner.get('/api/pathfinder/tasks?stageKey=pathfinder.stage.03');
    expect(saved.body.tasks[0]).toMatchObject({ id: taskId, evidence_title: null, evidence_url: null, evidence_document: expect.objectContaining({ id: privateDocumentA }) });
    const cleared = await owner.patch(`/api/pathfinder/tasks/${taskId}`).set('x-csrf-token', await csrf(owner)).send({ evidenceDocumentId: null });
    expect(cleared.status).toBe(200);
    saved = await owner.get('/api/pathfinder/tasks?stageKey=pathfinder.stage.03');
    expect(saved.body.tasks[0]).toMatchObject({ id: taskId, evidence_document: null, evidence_title: null, evidence_url: null });
  });

  it('rejects cross-account, future-stage, duplicate, and credential-bearing prerequisites or evidence', async () => {
    const source = await owner.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(owner)).send({ stageKey: 'pathfinder.stage.16', title: 'Review destination authority guidance' });
    expect(source.status).toBe(201);
    const sourceId = source.body.task.id as string;
    const futureDependency = await owner.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(owner)).send({ stageKey: 'pathfinder.stage.01', title: 'Plan early-stage task', dependsOnTaskIds: [sourceId] });
    expect(futureDependency.status).toBe(400);
    const foreignDependency = await other.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(other)).send({ stageKey: 'pathfinder.stage.02', title: 'Private account task', dependsOnTaskIds: [sourceId] });
    expect(foreignDependency.status).toBe(400);
    const duplicateDependency = await owner.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(owner)).send({ stageKey: 'pathfinder.stage.16', title: 'Duplicate prerequisites', dependsOnTaskIds: [sourceId, sourceId] });
    expect(duplicateDependency.status).toBe(400);
    const unsafeEvidence = await owner.post('/api/pathfinder/tasks').set('x-csrf-token', await csrf(owner)).send({ stageKey: 'pathfinder.stage.01', title: 'Unsafe source', evidenceTitle: 'Credential source', evidenceUrl: 'https://user:secret@example.org/path' });
    expect(unsafeEvidence.status).toBe(400);
    expect((await owner.post('/api/pathfinder/tasks').send({ stageKey: 'pathfinder.stage.01', title: 'Missing CSRF token' })).status).toBe(403);
    const deleted = await owner.delete('/api/account').set('x-csrf-token', await csrf(owner)).send({ confirmEmail: emailA });
    expect(deleted.status, JSON.stringify(deleted.body)).toBe(204);
    const residual = await pool.query('SELECT (SELECT count(*)::int FROM pathfinder_tasks WHERE user_id=$1) AS tasks,(SELECT count(*)::int FROM pathfinder_task_events WHERE user_id=$1) AS events,(SELECT count(*)::int FROM student_documents WHERE user_id=$1) AS documents,(SELECT count(*)::int FROM pathfinder_task_documents WHERE user_id=$1) AS attachments', [userA]);
    expect(residual.rows[0]).toEqual({ tasks: 0, events: 0, documents: 0, attachments: 0 });
  });
});
