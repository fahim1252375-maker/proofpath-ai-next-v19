import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { closeDatabase, pool } from '../db/index.js';
import { createApp } from '../src/app.js';

// This test is run only against the separately-created disposable test DB.
// Its authenticated release action simulates the guarded owner control in test
// data; it does not publish the package outside the disposable test database.
const app = createApp();
const stamp = Date.now();
const password = 'Disposable-source-listed-Password-731';
const admin = request.agent(app);
const student = request.agent(app);
const otherStudent = request.agent(app);
const releaseKey = 'proofpath-source-listed-discovery-2026-12-v1';
let adminId = '';
let studentId = '';
let otherStudentId = '';
let adminCsrf = '';
let studentCsrf = '';
let otherStudentCsrf = '';
let releaseId = '';
let savedOpportunityId = '';
let manifestText = '';
let recordsText = '';
let manifestSha256 = '';

async function csrf(agent: typeof admin) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return String(response.body.csrfToken);
}
async function register(agent: typeof admin, email: string) {
  const token = await csrf(agent);
  const response = await agent.post('/api/auth/register').set('x-csrf-token', token).send({ email, password, termsAccepted: true });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return String(response.body.user.id);
}
const withCsrf = (agent: typeof admin, token: string) => agent.set('x-csrf-token', token);

beforeAll(async () => {
  adminId = await register(admin, `source-listed-admin-${stamp}@proofpath.invalid`);
  studentId = await register(student, `source-listed-student-${stamp}@proofpath.invalid`);
  otherStudentId = await register(otherStudent, `source-listed-other-${stamp}@proofpath.invalid`);
  await pool.query("UPDATE users SET role='admin' WHERE id=$1", [adminId]);
  adminCsrf = await csrf(admin);
  studentCsrf = await csrf(student);
  otherStudentCsrf = await csrf(otherStudent);
  const releaseRoot = new URL('../../catalogue/source-listed-discovery/release-v1/', import.meta.url);
  manifestText = await readFile(new URL('manifest.json', releaseRoot), 'utf8');
  recordsText = await readFile(new URL('records.json', releaseRoot), 'utf8');
  const manifest = JSON.parse(manifestText) as { releaseKey: string };
  expect(manifest.releaseKey).toBe(releaseKey);
  const { createHash } = await import('node:crypto');
  manifestSha256 = createHash('sha256').update(manifestText, 'utf8').digest('hex');
  await pool.query('DELETE FROM source_listed_discovery_records WHERE release_id IN (SELECT id FROM source_listed_discovery_releases WHERE release_key=$1)', [releaseKey]);
  await pool.query('DELETE FROM source_listed_discovery_releases WHERE release_key=$1', [releaseKey]);
});

afterAll(async () => {
  if (releaseKey) {
    await pool.query('DELETE FROM source_listed_discovery_records WHERE release_id IN (SELECT id FROM source_listed_discovery_releases WHERE release_key=$1)', [releaseKey]);
    await pool.query('DELETE FROM source_listed_discovery_releases WHERE release_key=$1', [releaseKey]);
  }
  const ids = [adminId, studentId, otherStudentId].filter(Boolean);
  if (ids.length) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
  await closeDatabase();
});

describe('separate source-listed discovery lifecycle', () => {
  it('imports idempotently into prepared tables only and keeps candidates hidden', async () => {
    const absent = await request(app).get('/api/source-listed-discovery?type=university');
    expect(absent.status).toBe(200);
    expect(absent.body).toMatchObject({ release: null, records: [], pagination: { total: 0 } });

    expect((await student.get('/api/admin/source-listed-discovery/releases')).status).toBe(403);
    expect((await admin.post('/api/admin/source-listed-discovery/imports').send({ manifestText, recordsText })).status).toBe(403);
    const imported = await withCsrf(admin, adminCsrf).post('/api/admin/source-listed-discovery/imports').send({ manifestText, recordsText });
    expect(imported.status, JSON.stringify(imported.body)).toBe(200);
    expect(imported.body).toMatchObject({ created: true, state: 'prepared', publiclyVisible: false, recordCount: 273 });
    releaseId = (await pool.query('SELECT id FROM source_listed_discovery_releases WHERE release_key=$1', [releaseKey])).rows[0].id;

    const repeated = await withCsrf(admin, adminCsrf).post('/api/admin/source-listed-discovery/imports').send({ manifestText, recordsText });
    expect(repeated.status).toBe(200);
    expect(repeated.body).toMatchObject({ created: false, state: 'prepared', publiclyVisible: false, recordCount: 273 });
    expect((await pool.query('SELECT count(*)::int AS count FROM source_listed_discovery_records WHERE release_id=$1', [releaseId])).rows[0].count).toBe(273);
    expect((await request(app).get('/api/source-listed-discovery')).body.records).toHaveLength(0);
    expect((await request(app).get('/api/education/universities?q=Adams%20State%20University')).body.universities).toHaveLength(0);
    expect((await request(app).get('/api/education/programs?q=Computer%20Science')).body.programs).toHaveLength(0);
    expect((await request(app).get('/api/scholarships?q=Aker')).body.scholarships).toHaveLength(0);
  });

  it('requires exact Administrator confirmation, publishes as source-listed only, and keeps verified catalogue isolated', async () => {
    const wrongHash = await withCsrf(admin, adminCsrf).post(`/api/admin/source-listed-discovery/releases/${releaseKey}/publish`).send({ manifestSha256: '0'.repeat(64), confirmationText: 'PUBLISH SOURCE-LISTED DISCOVERY' });
    expect(wrongHash.status).toBe(409);
    const wrongRole = await withCsrf(student, studentCsrf).post(`/api/admin/source-listed-discovery/releases/${releaseKey}/publish`).send({ manifestSha256, confirmationText: 'PUBLISH SOURCE-LISTED DISCOVERY' });
    expect(wrongRole.status).toBe(403);
    const published = await withCsrf(admin, adminCsrf).post(`/api/admin/source-listed-discovery/releases/${releaseKey}/publish`).send({ manifestSha256, confirmationText: 'PUBLISH SOURCE-LISTED DISCOVERY' });
    expect(published.status, JSON.stringify(published.body)).toBe(200);
    expect(published.body.published).toBe(true);
    expect(published.body.release.content_sha256).toBe(JSON.parse(manifestText).contentSha256);

    const studentUniversityAccess = await student.get('/api/source-listed-discovery?type=university&page=1&pageSize=1');
    expect(studentUniversityAccess.status).toBe(200);
    expect(studentUniversityAccess.body.pagination.total).toBe(68);
    expect(studentUniversityAccess.body.records[0]).toMatchObject({ type: 'university', sourceListed: true, verified: false, statusLabel: 'Source-listed', verificationLabel: 'Not independently verified' });
    const studentProgrammeAccess = await student.get('/api/source-listed-discovery?type=programme&page=1&pageSize=1');
    expect(studentProgrammeAccess.body.pagination.total).toBe(157);
    const studentScholarshipAccess = await student.get('/api/source-listed-discovery?type=scholarship&page=1&pageSize=1');
    expect(studentScholarshipAccess.body.pagination.total).toBe(48);

    const universitySearch = await request(app).get('/api/source-listed-discovery?type=university&country=US&q=Adams&page=1&pageSize=1');
    expect(universitySearch.status).toBe(200);
    expect(universitySearch.body.pagination).toMatchObject({ total: 1, page: 1, pageSize: 1 });
    expect(universitySearch.body.records[0]).toMatchObject({ name: 'Adams State University', statusLabel: 'Source-listed', verificationLabel: 'Not independently verified', sourceListed: true, verified: false });
    expect(universitySearch.body.records[0]).not.toHaveProperty('reviewNotes');
    expect(universitySearch.body.records[0]).not.toHaveProperty('privateNotes');

    const universityCitySearch = await request(app).get('/api/source-listed-discovery?type=university&q=Alamosa&page=1&pageSize=1');
    expect(universityCitySearch.status).toBe(200);
    expect(universityCitySearch.body.pagination.total).toBe(1);
    expect(universityCitySearch.body.records[0]).toMatchObject({ name: 'Adams State University', city: 'Alamosa' });

    const pageOne = await request(app).get('/api/source-listed-discovery?type=university&country=BD&page=1&pageSize=1');
    const pageTwo = await request(app).get('/api/source-listed-discovery?type=university&country=BD&page=2&pageSize=1');
    expect(pageOne.body.pagination.total).toBe(29);
    expect(pageOne.body.records).toHaveLength(1);
    expect(pageTwo.body.records).toHaveLength(1);
    expect(pageOne.body.records[0].recordKey).not.toBe(pageTwo.body.records[0].recordKey);

    const ubc = await request(app).get('/api/source-listed-discovery/university/university-of-british-columbia');
    expect(ubc.status).toBe(200);
    expect(ubc.body.relatedProgrammes).toHaveLength(157);
    const program = await request(app).get('/api/source-listed-discovery/programme/ubc-computer-science-ba-bachelor-of-arts');
    expect(program.status).toBe(200);
    expect(program.body.relatedUniversity).toMatchObject({ name: 'University of British Columbia', type: 'university', verified: false });

    const programmesByUniversity = await request(app).get('/api/source-listed-discovery?type=programme&institution=British%20Columbia&degree=Bachelor&country=CA&page=1&pageSize=2');
    expect(programmesByUniversity.status).toBe(200);
    expect(programmesByUniversity.body.pagination.total).toBe(157);
    expect(programmesByUniversity.body.records).toHaveLength(2);
    expect(programmesByUniversity.body.records.every((record: { institutionName: string; degreeLevel: string }) => record.institutionName === 'University of British Columbia' && record.degreeLevel.includes('Bachelor'))).toBe(true);

    const scholarshipsByProvider = await request(app).get('/api/source-listed-discovery?type=scholarship&institution=Cambridge%20Trust&page=1&pageSize=3');
    expect(scholarshipsByProvider.status).toBe(200);
    expect(scholarshipsByProvider.body.pagination.total).toBeGreaterThan(0);
    expect(scholarshipsByProvider.body.records.every((record: { institutionName: string }) => record.institutionName === 'Cambridge Trust')).toBe(true);

    const scholarshipSearch = await request(app).get('/api/source-listed-discovery?type=scholarship&q=Aker');
    expect(scholarshipSearch.body.pagination.total).toBe(1);
    expect(scholarshipSearch.body.records[0]).toMatchObject({ name: 'Aker Scholarship at University of Cambridge', countryCode: null, verified: false });
    expect((await request(app).get('/api/education/universities?q=Adams%20State%20University')).body.universities).toHaveLength(0);
    expect((await request(app).get('/api/education/programs?q=Computer%20Science')).body.programs).toHaveLength(0);
    expect((await request(app).get('/api/scholarships?q=Aker')).body.scholarships).toHaveLength(0);
    expect((await pool.query("SELECT count(*)::int AS count FROM audit_events WHERE action='source_listed_discovery.release_published' AND target_id=$1", [releaseId])).rows[0].count).toBe(1);
  });

  it('keeps a student copy private and owner-scoped for later comparison and pathway use', async () => {
    const saved = await withCsrf(student, studentCsrf).post('/api/personal-opportunities').send({
      kind: 'university', opportunityName: 'Adams State University', institution: 'Adams State University', countryCode: 'US',
      officialWebsiteUrl: 'https://ope.ed.gov/dapip/api/institutions/107248',
      personalNotes: 'Saved from Source-Listed Discovery; not independently verified.',
    });
    expect(saved.status, JSON.stringify(saved.body)).toBe(201);
    savedOpportunityId = saved.body.opportunity.id;
    expect(saved.body.opportunity).toMatchObject({ record_origin: 'student_provided', verification_status: 'unverified', verified: false, student_provided: true });
    expect((await student.get('/api/personal-opportunities?q=Adams')).body.opportunities).toHaveLength(1);
    expect((await otherStudent.get('/api/personal-opportunities?q=Adams')).body.opportunities).toHaveLength(0);
    expect((await otherStudent.get(`/api/personal-opportunities/${savedOpportunityId}`)).status).toBe(404);
    expect(otherStudentCsrf).toBeTruthy();
  });
});
