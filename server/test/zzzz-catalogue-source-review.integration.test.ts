import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createHash } from 'node:crypto';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';
import { hashPassword } from '../src/lib.js';

const app = createApp();
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const email = `source-review-${stamp}@proofpath.invalid`;
const password = 'Strong-local-admin-password-86';
const name = `PP_TEST source review ${stamp}`;
let admin: ReturnType<typeof request.agent>;
let student: ReturnType<typeof request.agent>;
let adminId = '';
let universityId = '';
let sourceId = '';
let csrfAdmin = '';
let csrfStudent = '';
const snapshotText = '<!doctype html><title>Source review fixture</title><p>Synthetic local integration fixture.</p>';
const snapshotSha256 = createHash('sha256').update(snapshotText).digest('hex');

async function csrf(agent: ReturnType<typeof request.agent>) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return response.body.csrfToken as string;
}

describe('authenticated source-bound catalogue review', () => {
  beforeAll(async () => {
    await pool.query('SELECT 1');
    admin = request.agent(app);
    student = request.agent(app);
    csrfAdmin = await csrf(admin);
    csrfStudent = await csrf(student);
    const passwordHash = await hashPassword(password);
    const created = await pool.query(
      "INSERT INTO users(email,password_hash,role,terms_accepted_at) VALUES($1,$2,'admin',now()) RETURNING id",
      [email, passwordHash],
    );
    adminId = String(created.rows[0].id);
    const login = await admin.post('/api/auth/login').set('x-csrf-token', csrfAdmin).send({ email, password });
    expect(login.status).toBe(200);
    csrfAdmin = await csrf(admin);
    const studentCreated = await pool.query(
      "INSERT INTO users(email,password_hash,role,terms_accepted_at) VALUES($1,$2,'student',now()) RETURNING id",
      [`student-${email}`, passwordHash],
    );
    const studentLogin = await student.post('/api/auth/login').set('x-csrf-token', csrfStudent).send({ email: `student-${email}`, password });
    expect(studentLogin.status).toBe(200);
    csrfStudent = await csrf(student);
    const institution = await pool.query(
      "INSERT INTO universities(official_name,country_code,website_url,status,verification_status,created_by) VALUES($1,'BD','https://example.invalid/fixture','in_review','unverified',$2) RETURNING id",
      [name, studentCreated.rows[0].id],
    );
    universityId = String(institution.rows[0].id);
    const source = await pool.query(
      "INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,review_notes) VALUES($1,'https://example.invalid/official-fixture','Synthetic official source fixture','Synthetic Authority','official','unverified','Synthetic test fixture only') RETURNING id",
      [universityId],
    );
    sourceId = String(source.rows[0].id);
    for (const [fieldName, fieldValue] of [
      ['official_name', name],
      ['country_code', 'BD'],
      ['website_url', 'https://example.invalid/fixture'],
    ]) {
      await pool.query(
        "INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status) VALUES($1,$2,$3,$4,'unverified')",
        [universityId, sourceId, fieldName, fieldValue],
      );
    }
  });

  it('rejects students and the legacy verification route, then persists exact snapshot and field decisions', async () => {
    expect((await student.get('/api/admin/catalogue/source-review')).status).toBe(403);
    const legacy = await admin.patch(`/api/admin/catalogue/verification/education/${sourceId}`)
      .set('x-csrf-token', csrfAdmin)
      .send({ decision: 'verified', notes: 'This legacy path must not bypass the evidence workflow.' });
    expect(legacy.status).toBe(409);

    const sourceList = await admin.get('/api/admin/catalogue/source-review');
    expect(sourceList.status).toBe(200);
    expect(sourceList.body.education.find((source: { id: string }) => source.id === sourceId).field_evidence).toHaveLength(3);
    const snapshot = {
      fileName: 'synthetic-official-source.html',
      mediaType: 'text/html',
      base64: Buffer.from(snapshotText).toString('base64'),
      sha256: snapshotSha256,
    };
    const invalid = await admin.patch(`/api/admin/catalogue/source-review/education/${sourceId}`)
      .set('x-csrf-token', csrfAdmin)
      .send({ decision: 'verified', notes: 'Synthetic source hash mismatch test.', snapshot: { ...snapshot, sha256: '0'.repeat(64) } });
    expect(invalid.status).toBe(409);
    expect((await pool.query('SELECT count(*)::int AS count FROM catalogue_source_reviews')).rows[0].count).toBe(0);

    const fieldDecisions = ['official_name', 'country_code', 'website_url'].map(fieldName => ({
      fieldName,
      decisionType: 'APPROVE_CLAIM',
      rationale: `Synthetic test snapshot supports the ${fieldName} fixture field.`,
    }));
    const reviewed = await admin.patch(`/api/admin/catalogue/source-review/education/${sourceId}`)
      .set('x-csrf-token', csrfAdmin)
      .send({
        decision: 'verified',
        notes: 'Synthetic integration source snapshot; no real catalogue facts are asserted.',
        nextReviewAt: '2027-12-01T12:00:00.000Z',
        snapshot,
        fieldDecisions,
      });
    expect(reviewed.status, JSON.stringify(reviewed.body)).toBe(201);
    expect(reviewed.body.review).toMatchObject({ snapshotSha256, fieldsReviewed: 3 });
    const retained = await pool.query(
      "SELECT s.sha256,encode(s.snapshot_bytes,$$base64$$) AS snapshot_base64,r.reviewed_by FROM catalogue_source_review_snapshots s JOIN catalogue_source_reviews r ON r.id=s.source_review_id WHERE r.education_source_id=$1",
      [sourceId],
    );
    expect(retained.rows).toHaveLength(1);
    expect(retained.rows[0]).toMatchObject({ sha256: snapshotSha256, reviewed_by: adminId });
    expect(Buffer.from(retained.rows[0].snapshot_base64, 'base64').toString()).toBe(snapshotText);
    const ledger = await pool.query(
      "SELECT count(*)::int AS count,bool_and(reviewer_id=$2) AS authenticated, bool_and(evidence_sha256=$3) AS exact_hash FROM reviewer_decision_ledger WHERE entity_id=$1 AND reference_type='claim'",
      [universityId, adminId, snapshotSha256],
    );
    expect(ledger.rows[0]).toEqual({ count: 3, authenticated: true, exact_hash: true });
    const gate = await admin.get(`/api/admin/catalogue-gates/universities/${universityId}`);
    expect(gate.status).toBe(200);
    expect(gate.body.evaluation.gates.VERIFIED.allowed).toBe(true);
    expect(gate.body.record.lifecycleState).toBe('CANDIDATE');
    const publicRecord = await student.get(`/api/education/universities?q=${encodeURIComponent(name)}`);
    expect(publicRecord.status).toBe(200);
    expect(publicRecord.body.universities).toHaveLength(0);
  });

  afterAll(async () => {
    // These append-only synthetic ledger and source snapshot rows intentionally
    // remain in the disposable test database and disappear with that database.
    await closeDatabase();
  });
});
