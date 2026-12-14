import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app = createApp();
const stamp = Date.now();
const password = 'Disposable-catalogue-correction-test-Password-86';
const student = request.agent(app);
const other = request.agent(app);
const administrator = request.agent(app);
let studentId = '';
let otherId = '';
let adminId = '';
let universityId = '';
let universitySourceId = '';
let programId = '';
let scholarshipId = '';
const reportIds: string[] = [];

async function csrf(agent: typeof student) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return String(response.body.csrfToken);
}
async function register(agent: typeof student, email: string) {
  const token = await csrf(agent);
  const created = await agent.post('/api/auth/register').set('x-csrf-token', token).send({ email, password, termsAccepted: true });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  return String(created.body.user.id);
}

beforeAll(async () => {
  await pool.query('SELECT 1');
  studentId = await register(student, `correction-student-${stamp}@proofpath.invalid`);
  otherId = await register(other, `correction-other-${stamp}@proofpath.invalid`);
  adminId = await register(administrator, `correction-admin-${stamp}@proofpath.invalid`);
  await pool.query("UPDATE users SET role='admin' WHERE id=$1", [adminId]);

  const universityName = `PP_TEST correction ${stamp} university`;
  const university = await pool.query("INSERT INTO universities(official_name,country_code,status,verification_status) VALUES($1,'FI','in_review','unverified') RETURNING id", [universityName]);
  universityId = String(university.rows[0].id);
  const universitySource = await pool.query("INSERT INTO university_sources(university_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic correction source','official','officially_verified',now(),'permitted') RETURNING id", [universityId, `https://example.invalid/corrections/${stamp}/university`]);
  universitySourceId = String(universitySource.rows[0].id);
  for (const [field, value] of [['official_name', universityName], ['country_code', 'FI'], ['recognition_status', 'Synthetic integration evidence only']]) {
    await pool.query("INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [universityId, universitySourceId, field, value]);
  }
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [universityId]);

  const program = await pool.query("INSERT INTO academic_programs(university_id,official_title,degree_level,subject,entry_year,application_url,status,verification_status) VALUES($1,'Synthetic correction programme','Bachelor','Computer Science',2099,'https://example.invalid/corrections/apply','in_review','unverified') RETURNING id", [universityId]);
  programId = String(program.rows[0].id);
  const programSource = await pool.query("INSERT INTO university_sources(program_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic programme source','official','officially_verified',now(),'permitted') RETURNING id", [programId, `https://example.invalid/corrections/${stamp}/program`]);
  for (const [field, value] of [['official_title', 'Synthetic correction programme'], ['degree_level', 'Bachelor'], ['requirements', 'Synthetic fixture requirement'], ['application_url', 'https://example.invalid/corrections/apply'], ['applicant_country_eligibility', 'Synthetic fixture only']]) {
    await pool.query("INSERT INTO education_field_evidence(program_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2099,'officially_verified',now())", [programId, programSource.rows[0].id, field, value]);
  }
  await pool.query("UPDATE academic_programs SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [programId]);

  const scholarship = await pool.query("INSERT INTO scholarships(title,organization,country_code,degree_level,funding_coverage,deadline,application_url,entry_year,status,verification_status) VALUES('Synthetic correction award','Synthetic QA provider','FI','Bachelor','Synthetic QA coverage','2099-12-31','https://example.invalid/corrections/award',2099,'in_review','unverified') RETURNING id");
  scholarshipId = String(scholarship.rows[0].id);
  const scholarshipSource = await pool.query("INSERT INTO scholarship_sources(scholarship_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic scholarship source','official','officially_verified',now(),'permitted') RETURNING id", [scholarshipId, `https://example.invalid/corrections/${stamp}/scholarship`]);
  for (const [field, value] of [['title', 'Synthetic correction award'], ['country_code', 'FI'], ['degree_level', 'Bachelor'], ['funding', 'Synthetic QA coverage'], ['application_url', 'https://example.invalid/corrections/award'], ['deadline', '2099-12-31'], ['applicant_country_eligibility', 'Synthetic QA fixture only']]) {
    await pool.query("INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2099,'officially_verified',now())", [scholarshipId, scholarshipSource.rows[0].id, field, value]);
  }
  await pool.query("UPDATE scholarships SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [scholarshipId]);
});

afterAll(async () => {
  if (studentId || otherId || adminId) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[studentId, otherId, adminId].filter(Boolean)]);
  if (universityId) await pool.query('DELETE FROM universities WHERE id=$1', [universityId]);
  if (scholarshipId) await pool.query('DELETE FROM scholarships WHERE id=$1', [scholarshipId]);
  await closeDatabase();
});

describe('evidence passport correction workflow', () => {
  it('accepts field/source-specific student reports and exposes only safe public status', async () => {
    expect((await request(app).get('/api/catalogue/corrections/mine')).status).toBe(401);
    expect((await request(app).get(`/api/catalogue/corrections/status?type=university&recordId=${universityId}`)).body).toEqual({ status: 'not_reported' });
    const token = await csrf(student);
    const payload = { recordType: 'university', recordId: universityId, issueType: 'broken_official_source', sourceId: universitySourceId, explanation: 'The official institution page currently returns an error when opened.' };
    expect((await student.post('/api/catalogue/corrections').send(payload)).status).toBe(403);
    expect((await student.post('/api/catalogue/corrections').set('x-csrf-token', token).send({ ...payload, recordId: 'd68741bf-f9f0-4627-927b-94f8ad31c4e9' })).status).toBe(404);
    expect((await student.post('/api/catalogue/corrections').set('x-csrf-token', token).send({ ...payload, sourceId: 'd68741bf-f9f0-4627-927b-94f8ad31c4e9' })).status).toBe(400);

    const universityReport = await student.post('/api/catalogue/corrections').set('x-csrf-token', token).send(payload);
    expect(universityReport.status, JSON.stringify(universityReport.body)).toBe(201);
    reportIds.push(String(universityReport.body.report.id));
    expect(universityReport.body.report.status).toBe('submitted');
    const programReport = await student.post('/api/catalogue/corrections').set('x-csrf-token', token).send({ recordType: 'program', recordId: programId, issueType: 'outdated_information', fieldName: 'teaching_language', explanation: 'Please check whether the linked official programme page has changed this detail.' });
    expect(programReport.status).toBe(201); reportIds.push(String(programReport.body.report.id));
    const scholarshipReport = await student.post('/api/catalogue/corrections').set('x-csrf-token', token).send({ recordType: 'scholarship', recordId: scholarshipId, issueType: 'conflicting_information', fieldName: 'deadline', explanation: 'The current official award page and this recorded deadline appear to differ.' });
    expect(scholarshipReport.status).toBe(201); reportIds.push(String(scholarshipReport.body.report.id));

    const mine = await student.get(`/api/catalogue/corrections/mine?type=university&recordId=${universityId}`);
    expect(mine.status).toBe(200); expect(mine.body.reports).toHaveLength(1);
    expect(mine.body.reports[0]).toMatchObject({ id: universityReport.body.report.id, status: 'submitted', issue_type: 'broken_official_source' });
    expect(mine.body.reports[0].history).toMatchObject([{ event_type: 'report_submitted', to_status: 'submitted' }]);
    expect((await other.get('/api/catalogue/corrections/mine')).body.reports).toEqual([]);
    expect((await student.get('/api/admin/catalogue-corrections')).status).toBe(403);
    const publicStatus = await request(app).get(`/api/catalogue/corrections/status?type=university&recordId=${universityId}`);
    expect(publicStatus.body).toEqual({ status: 'under_review' });
    expect(JSON.stringify(publicStatus.body)).not.toContain(payload.explanation);
    expect(JSON.stringify(publicStatus.body)).not.toContain(`correction-student-${stamp}`);
  });

  it('records admin decisions immutably without changing publication, and erases account identity', async () => {
    const noAdminToken = await csrf(student);
    expect((await administrator.post('/api/catalogue/corrections').set('x-csrf-token', await csrf(administrator)).send({ recordType: 'university', recordId: universityId, issueType: 'incorrect_information', fieldName: 'official_name', explanation: 'An administrator account may not create a student report here.' })).status).toBe(403);
    const adminQueue = await administrator.get('/api/admin/catalogue-corrections');
    expect(adminQueue.status).toBe(200);
    const universityReport = adminQueue.body.reports.find((row: { id: string }) => row.id === reportIds[0]);
    expect(universityReport).toMatchObject({ record_title: `PP_TEST correction ${stamp} university`, submitter_email: `correction-student-${stamp}@proofpath.invalid`, status: 'submitted' });
    expect(universityReport.history).toHaveLength(1);
    expect((await student.delete(`/api/admin/catalogue-corrections/${reportIds[0]}`).set('x-csrf-token', noAdminToken)).status).toBe(403);

    const adminToken = await csrf(administrator);
    expect((await administrator.patch(`/api/admin/catalogue-corrections/${reportIds[0]}`).set('x-csrf-token', adminToken).send({ status: 'resolved', reviewerNote: 'Review rationale is required for every decision.' })).status).toBe(400);
    expect((await administrator.patch(`/api/admin/catalogue-corrections/${reportIds[0]}`).set('x-csrf-token', adminToken).send({ status: 'under_review', reviewerNote: 'The administrator has started checking the attached official source.' })).body.report.status).toBe('under_review');
    expect((await administrator.patch(`/api/admin/catalogue-corrections/${reportIds[0]}`).set('x-csrf-token', adminToken).send({ status: 'resolved', reviewerNote: 'The reported official page was checked; no catalogue edit was required.' })).body.report.status).toBe('resolved');
    expect((await request(app).get(`/api/catalogue/corrections/status?type=university&recordId=${universityId}`)).body).toEqual({ status: 'reviewed' });
    expect((await administrator.patch(`/api/admin/catalogue-corrections/${reportIds[0]}`).set('x-csrf-token', adminToken).send({ status: 'under_review', reviewerNote: 'Reopen after new evidence was received from the student.' })).body.report.status).toBe('under_review');
    expect((await request(app).get(`/api/catalogue/corrections/status?type=university&recordId=${universityId}`)).body).toEqual({ status: 'under_review' });
    expect((await administrator.patch(`/api/admin/catalogue-corrections/${reportIds[1]}`).set('x-csrf-token', adminToken).send({ status: 'resolved', reviewerNote: 'Invalid transition test should not be accepted.' })).status).toBe(400);

    const history = await pool.query('SELECT event_type,from_status,to_status,reviewer_note FROM catalogue_correction_report_events WHERE report_id=$1 ORDER BY created_at,id', [reportIds[0]]);
    expect(history.rows.map(row => row.to_status)).toEqual(['submitted', 'under_review', 'resolved', 'under_review']);
    expect(history.rows[2].reviewer_note).toContain('no catalogue edit');
    await expect(pool.query('UPDATE catalogue_correction_report_events SET reviewer_note=\'tampered\' WHERE report_id=$1', [reportIds[0]])).rejects.toThrow(/append-only/i);
    await expect(pool.query('UPDATE catalogue_correction_reports SET explanation=\'tampered correction explanation long enough\' WHERE id=$1', [reportIds[0]])).rejects.toThrow(/immutable/i);
    const catalogue = await pool.query('SELECT status,verification_status FROM universities WHERE id=$1', [universityId]);
    expect(catalogue.rows[0]).toEqual({ status: 'published', verification_status: 'officially_verified' });
    const audit = await pool.query("SELECT count(*)::int AS count FROM audit_events WHERE target_type='catalogue_correction_report' AND target_id=$1", [reportIds[0]]);
    expect(audit.rows[0].count).toBe(4);
    const allReports = (await administrator.get('/api/admin/catalogue-corrections?all=true')).body.reports as Array<{ id: string }>;
    expect(allReports.filter(report => reportIds.includes(report.id))).toHaveLength(3);

    await pool.query('DELETE FROM users WHERE id=$1', [studentId]); studentId = '';
    const anonymized = await pool.query('SELECT submitted_by FROM catalogue_correction_reports WHERE id=$1', [reportIds[0]]);
    expect(anonymized.rows[0].submitted_by).toBeNull();
    expect((await administrator.get('/api/admin/catalogue-corrections?all=true')).body.reports.find((row: { id: string }) => row.id === reportIds[0]).submitter_email).toBeNull();
  });
});
