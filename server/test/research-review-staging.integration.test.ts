import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';
import { hashPassword } from '../src/lib.js';
import { buildResearchPersistencePayload } from '../src/modules/research-review/packet.js';
import { persistIngestionRun, persistencePayloadSchema } from '../src/modules/data-lifecycle/persistence.js';

const app = createApp();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const studentEmail = `research-student-${suffix}@proofpath.invalid`;
const adminEmail = `research-admin-${suffix}@proofpath.invalid`;
const adminPassword = 'Disposable-research-admin-Password-94';
const idempotencyKey = 'v19-research-preview-1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec';
const endpoint = '/api/admin/research-review';
const student = request.agent(app);
const admin = request.agent(app);
let studentId = '';
let adminId = '';
let adminCsrf = '';
let baselineCatalogueCounts: { universities: number; programs: number; scholarships: number } | undefined;

async function csrf(agent: typeof student) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return response.body.csrfToken as string;
}

beforeAll(async () => {
  await pool.query('SELECT 1');
  const counts = await pool.query(`SELECT
    (SELECT count(*)::int FROM universities) AS universities,
    (SELECT count(*)::int FROM academic_programs) AS programs,
    (SELECT count(*)::int FROM scholarships) AS scholarships`);
  baselineCatalogueCounts = counts.rows[0];

  const existing = await pool.query('SELECT id FROM ingestion_batches WHERE idempotency_key=$1', [idempotencyKey]);
  expect(existing.rows, 'The isolated staging test database must not already contain the V23 batch.').toHaveLength(0);

  const studentToken = await csrf(student);
  const registration = await student.post('/api/auth/register').set('x-csrf-token', studentToken)
    .send({ email: studentEmail, password: 'Disposable-student-Password-72', termsAccepted: true });
  expect(registration.status, JSON.stringify(registration.body)).toBe(201);
  studentId = registration.body.user.id;

  const passwordHash = await hashPassword(adminPassword);
  const inserted = await pool.query("INSERT INTO users(email,password_hash,role,terms_accepted_at) VALUES($1,$2,'admin',now()) RETURNING id", [adminEmail, passwordHash]);
  adminId = inserted.rows[0].id as string;
  const loginToken = await csrf(admin);
  const login = await admin.post('/api/auth/login').set('x-csrf-token', loginToken).send({ email: adminEmail, password: adminPassword });
  expect(login.status, JSON.stringify(login.body)).toBe(200);
  adminCsrf = await csrf(admin);
});

afterAll(async () => {
  const batches = await pool.query('SELECT id FROM ingestion_batches WHERE idempotency_key=$1', [idempotencyKey]);
  for (const batch of batches.rows) {
    await pool.query("DELETE FROM audit_events WHERE target_type='ingestion_batch' AND target_id=$1", [batch.id]);
    await pool.query('DELETE FROM ingestion_lineage WHERE record_id IN (SELECT id FROM ingestion_records WHERE batch_id=$1)', [batch.id]);
    await pool.query('DELETE FROM ingestion_quality_findings WHERE batch_id=$1', [batch.id]);
    await pool.query('DELETE FROM ingestion_records WHERE batch_id=$1', [batch.id]);
    await pool.query('DELETE FROM ingestion_source_artifacts WHERE batch_id=$1', [batch.id]);
    await pool.query('DELETE FROM ingestion_batches WHERE id=$1', [batch.id]);
  }
  const ids = [studentId, adminId].filter(Boolean);
  if (ids.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
  await closeDatabase();
});

describe('V23 private research review staging', () => {
  it('requires authentication, administrator role and CSRF before a write', async () => {
    expect((await request(app).get(`${endpoint}/packet`)).status).toBe(401);
    expect((await student.get(`${endpoint}/packet`)).status).toBe(403);
    expect((await admin.post(`${endpoint}/persist`).send({})).status).toBe(403);
    expect((await admin.post(`${endpoint}/persist`).set('x-csrf-token', 'wrong-token').send({})).status).toBe(403);

    const packet = await admin.get(`${endpoint}/packet`);
    expect(packet.status).toBe(200);
    expect(packet.body.persistence).toMatchObject({ enabled: true, mode: 'review_queue_only', state: 'not_staged', databaseWritten: false });
    expect(packet.body.counts).toMatchObject({ universities: 30, programmes: 25, scholarships: 16, total: 71, reviewRequired: 71, verified: 0, importReady: 0, approved: 0, published: 0 });
  });

  it('stages one exact review-only batch under concurrent and repeated requests', async () => {
    const responses = await Promise.all([
      admin.post(`${endpoint}/persist`).set('x-csrf-token', adminCsrf).send({}),
      admin.post(`${endpoint}/persist`).set('x-csrf-token', adminCsrf).send({}),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 201]);
    expect(responses.every((response) => response.body.import_performed === false && response.body.publication_performed === false)).toBe(true);
    expect(responses.map((response) => response.body.idempotent).sort()).toEqual([false, true]);
    expect(responses.every((response) => response.body.persistence.mode === 'review_queue_only')).toBe(true);

    const repeated = await admin.post(`${endpoint}/persist`).set('x-csrf-token', adminCsrf).send({});
    expect(repeated.status).toBe(200);
    expect(repeated.body.idempotent).toBe(true);

    const batch = await pool.query('SELECT id,status,source_count,record_count,database_written,metadata FROM ingestion_batches WHERE idempotency_key=$1', [idempotencyKey]);
    expect(batch.rows).toHaveLength(1);
    expect(batch.rows[0]).toMatchObject({ status: 'review_required', source_count: 9, record_count: 71, database_written: true });
    expect(batch.rows[0].metadata).toMatchObject({ reviewOnly: true, allCandidatesReviewRequired: true, automaticVerification: false, automaticImport: false, automaticApproval: false, automaticPublication: false });
    const batchId = batch.rows[0].id as string;

    const [sources, records, lineage, findings, audit, catalogue, states, sourceStates, lineageStates, repeatedSourceIds] = await Promise.all([
      pool.query('SELECT count(*)::int AS count FROM ingestion_source_artifacts WHERE batch_id=$1', [batchId]),
      pool.query('SELECT count(*)::int AS count FROM ingestion_records WHERE batch_id=$1', [batchId]),
      pool.query('SELECT count(*)::int AS count FROM ingestion_lineage l JOIN ingestion_records r ON r.id=l.record_id WHERE r.batch_id=$1', [batchId]),
      pool.query('SELECT count(*)::int AS count FROM ingestion_quality_findings WHERE batch_id=$1', [batchId]),
      pool.query("SELECT actor_id,metadata FROM audit_events WHERE action='ingestion.batch.persisted' AND target_id=$1", [batchId]),
      pool.query(`SELECT
        (SELECT count(*)::int FROM universities) AS universities,
        (SELECT count(*)::int FROM academic_programs) AS programs,
        (SELECT count(*)::int FROM scholarships) AS scholarships`),
      pool.query('SELECT review_state,count(*)::int AS count FROM ingestion_records WHERE batch_id=$1 GROUP BY review_state', [batchId]),
      pool.query('SELECT status,count(*)::int AS count FROM ingestion_source_artifacts WHERE batch_id=$1 GROUP BY status', [batchId]),
      pool.query('SELECT l.review_state,count(*)::int AS count FROM ingestion_lineage l JOIN ingestion_records r ON r.id=l.record_id WHERE r.batch_id=$1 GROUP BY l.review_state', [batchId]),
      pool.query("SELECT count(*)::int AS count FROM ingestion_lineage l JOIN ingestion_records r ON r.id=l.record_id WHERE r.batch_id=$1 AND l.field_name LIKE 'source_id#%'", [batchId]),
    ]);
    expect([sources.rows[0].count, records.rows[0].count, lineage.rows[0].count, findings.rows[0].count]).toEqual([9, 71, 813, 161]);
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({ actor_id: adminId, metadata: { idempotencyKey, recordCount: 71, sourceCount: 9, databaseWritten: true, publicationPerformed: false } });
    expect(catalogue.rows[0]).toEqual(baselineCatalogueCounts);
    expect(states.rows).toEqual([{ review_state: 'review_required', count: 71 }]);
    expect(sourceStates.rows).toEqual([{ status: 'parsed', count: 9 }]);
    expect(lineageStates.rows).toEqual([{ review_state: 'human_review_required', count: 813 }]);
    expect(repeatedSourceIds.rows[0].count).toBe(3);
    expect(responses[0].body.persistence.counts).toMatchObject({ sourceCount: 9, recordCount: 71, lineageCount: 813, qualityFindingCount: 161 });

    const stagedPacket = await admin.get(`${endpoint}/packet`);
    expect(stagedPacket.status).toBe(200);
    expect(stagedPacket.body.persistence).toMatchObject({ enabled: true, mode: 'review_queue_only', state: 'review_required', databaseWritten: true, counts: { sourceCount: 9, recordCount: 71, lineageCount: 813, qualityFindingCount: 161 } });

    const payload = await buildResearchPersistencePayload();
    const rollbackKey = `v23-rollback-${suffix}`;
    const invalid = { ...payload, idempotencyKey: rollbackKey, lineage: [{ ...payload.lineage[0], sourcePath: 'missing-artifact.csv' }, ...payload.lineage.slice(1)] };
    expect(persistencePayloadSchema.safeParse(invalid).success).toBe(false);
    await expect(persistIngestionRun(adminId, invalid as never)).rejects.toBeTruthy();
    const rolledBack = await pool.query('SELECT count(*)::int AS count FROM ingestion_batches WHERE idempotency_key=$1', [rollbackKey]);
    expect(rolledBack.rows[0].count).toBe(0);
  });

  it('allows only an explicitly allowlisted Student to read a sanitized candidate preview', async () => {
    const priorAllowlist = process.env.RESEARCH_CANDIDATE_PREVIEW_STUDENT_EMAILS;
    try {
      delete process.env.RESEARCH_CANDIDATE_PREVIEW_STUDENT_EMAILS;
      expect((await student.get('/api/research-review/preview')).status).toBe(403);
      expect((await student.get(endpoint + '/packet')).status).toBe(403);

      process.env.RESEARCH_CANDIDATE_PREVIEW_STUDENT_EMAILS = studentEmail;
      const response = await student.get('/api/research-review/preview');
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      expect(response.headers['cache-control']).toContain('no-store');
      expect(response.body).toMatchObject({
        preview: true,
        counts: { universities: 30, programmes: 25, scholarships: 16, total: 71 },
      });
      expect(response.body.label).toContain('not yet formally verified or published');
      expect(response.body.candidates).toHaveLength(71);
      expect(response.body.candidates.every((candidate: { status: string }) => candidate.status === 'review-required')).toBe(true);
      const safe = JSON.stringify(response.body);
      for (const privateField of ['stableKey', 'canonicalId', 'reviewer_note', 'sha256', 'qualityFindings', 'normalized_record', 'raw_record']) {
        expect(safe).not.toContain(privateField);
      }
      const detail = await student.get('/api/research-review/preview/university-001');
      expect(detail.status).toBe(200);
      expect(detail.body.candidate).toMatchObject({ previewId: 'university-001', type: 'university', status: 'review-required' });
    } finally {
      if (priorAllowlist === undefined) delete process.env.RESEARCH_CANDIDATE_PREVIEW_STUDENT_EMAILS;
      else process.env.RESEARCH_CANDIDATE_PREVIEW_STUDENT_EMAILS = priorAllowlist;
    }
  });
});
