import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app = createApp();
const stamp = Date.now();
const password = 'Disposable-catalogue-comparison-test-Password-82';
const first = request.agent(app);
const second = request.agent(app);
let firstUserId = '';
let secondUserId = '';
const universityIds: string[] = [];
let unpublishedUniversityId = '';
let publishedProgramId = '';
let orphanProgramId = '';
let publishedScholarshipId = '';

async function csrf(agent: typeof first) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return String(response.body.csrfToken);
}
async function register(agent: typeof first, email: string) {
  const token = await csrf(agent);
  const created = await agent.post('/api/auth/register').set('x-csrf-token', token)
    .send({ email, password, termsAccepted: true });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  return String(created.body.user.id);
}
async function createUniversity(index: number, published: boolean) {
  const name = `PP_TEST comparison ${stamp} university ${index}`;
  const row = await pool.query(
    "INSERT INTO universities(official_name,country_code,status,verification_status) VALUES($1,'FI','in_review','unverified') RETURNING id",
    [name],
  );
  const id = String(row.rows[0].id);
  if (published) {
    const source = await pool.query(
      "INSERT INTO university_sources(university_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic comparison fixture','official','officially_verified',now(),'permitted') RETURNING id",
      [id, `https://example.invalid/comparison/${stamp}/university-${index}`],
    );
    for (const [field, value] of [['official_name', name], ['country_code', 'FI'], ['recognition_status', 'Synthetic comparison fixture only']]) {
      await pool.query("INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [id, source.rows[0].id, field, value]);
    }
    await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [id]);
  }
  return id;
}

beforeAll(async () => {
  await pool.query('SELECT 1');
  firstUserId = await register(first, `comparison-owner-${stamp}@proofpath.invalid`);
  secondUserId = await register(second, `comparison-other-${stamp}@proofpath.invalid`);
  for (let index = 1; index <= 5; index += 1) universityIds.push(await createUniversity(index, true));
  unpublishedUniversityId = await createUniversity(6, false);
  const program = await pool.query(
    "INSERT INTO academic_programs(university_id,official_title,degree_level,subject,entry_year,application_url,status,verification_status) VALUES($1,'Synthetic comparison programme','Bachelor','Computer Science',2099,'https://example.invalid/comparison/apply','in_review','unverified') RETURNING id",
    [universityIds[0]],
  );
  publishedProgramId = String(program.rows[0].id);
  const programSource = await pool.query(
    "INSERT INTO university_sources(program_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic comparison programme source','official','officially_verified',now(),'permitted') RETURNING id",
    [publishedProgramId, `https://example.invalid/comparison/${stamp}/program`],
  );
  for (const [field, value] of [['official_title', 'Synthetic comparison programme'], ['degree_level', 'Bachelor'], ['requirements', 'Synthetic local fixture requirement'], ['application_url', 'https://example.invalid/comparison/apply'], ['applicant_country_eligibility', 'Synthetic fixture only']]) {
    await pool.query("INSERT INTO education_field_evidence(program_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2099,'officially_verified',now())", [publishedProgramId, programSource.rows[0].id, field, value]);
  }
  await pool.query("UPDATE academic_programs SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [publishedProgramId]);
  const orphan = await pool.query(
    "INSERT INTO academic_programs(university_id,official_title,degree_level,subject,status,verification_status) VALUES($1,'Synthetic unpublished-parent programme','Bachelor','Computer Science','in_review','unverified') RETURNING id",
    [unpublishedUniversityId],
  );
  orphanProgramId = String(orphan.rows[0].id);
  const scholarship = await pool.query(
    "INSERT INTO scholarships(title,organization,country_code,degree_level,funding_coverage,deadline,application_url,entry_year,status,verification_status) VALUES('Synthetic comparison award','Synthetic provider','GB','Bachelor','Synthetic funding coverage','2099-12-31','https://example.invalid/comparison/award',2099,'in_review','unverified') RETURNING id",
  );
  publishedScholarshipId = String(scholarship.rows[0].id);
  const scholarshipSource = await pool.query(
    "INSERT INTO scholarship_sources(scholarship_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,'Synthetic comparison evidence','official','officially_verified',now(),'permitted') RETURNING id",
    [publishedScholarshipId, `https://example.invalid/comparison/${stamp}/scholarship`],
  );
  for (const [field, value] of [['title', 'Synthetic comparison award'], ['country_code', 'GB'], ['degree_level', 'Bachelor'], ['funding', 'Synthetic funding coverage'], ['application_url', 'https://example.invalid/comparison/award'], ['deadline', '2099-12-31'], ['applicant_country_eligibility', 'Synthetic QA fixture only']]) {
    await pool.query("INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2099,'officially_verified',now())", [publishedScholarshipId, scholarshipSource.rows[0].id, field, value]);
  }
  await pool.query("UPDATE scholarships SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [publishedScholarshipId]);
});

afterAll(async () => {
  if (firstUserId || secondUserId) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[firstUserId, secondUserId].filter(Boolean)]);
  if (universityIds.length || unpublishedUniversityId) await pool.query('DELETE FROM universities WHERE id=ANY($1::uuid[])', [[...universityIds, unpublishedUniversityId].filter(Boolean)]);
  if (publishedScholarshipId) await pool.query('DELETE FROM scholarships WHERE id=$1', [publishedScholarshipId]);
  await closeDatabase();
});

describe('persisted student catalogue comparisons', () => {
  it('enforces authentication, CSRF and published-only university/program relationships', async () => {
    expect((await request(app).get('/api/education/comparison')).status).toBe(401);
    const token = await csrf(first);
    expect((await first.put(`/api/education/comparison/university/${universityIds[0]}`).send({})).status).toBe(403);
    expect((await first.put(`/api/education/comparison/university/${unpublishedUniversityId}`).set('x-csrf-token', token).send({})).status).toBe(404);
    expect((await first.put(`/api/education/comparison/program/${orphanProgramId}`).set('x-csrf-token', token).send({})).status).toBe(404);
  });

  it('is idempotent, caps each record type at four, and scopes notes and deletion to the account', async () => {
    const token = await csrf(first);
    for (const id of universityIds.slice(0, 4)) {
      const added = await first.put(`/api/education/comparison/university/${id}`).set('x-csrf-token', token).send({});
      expect(added.status, JSON.stringify(added.body)).toBe(200);
      expect(added.body).toMatchObject({ added: true, created: true });
    }
    expect((await first.put(`/api/education/comparison/university/${universityIds[0]}`).set('x-csrf-token', token).send({})).body).toMatchObject({ added: true, created: false });
    expect((await first.put(`/api/education/comparison/university/${universityIds[4]}`).set('x-csrf-token', token).send({})).status).toBe(400);
    expect((await first.put(`/api/education/comparison/program/${publishedProgramId}`).set('x-csrf-token', token).send({})).body).toMatchObject({ added: true, created: true });
    expect((await first.put(`/api/education/comparison/scholarship/${publishedScholarshipId}`).set('x-csrf-token', token).send({})).body).toMatchObject({ added: true, created: true });

    expect((await first.patch(`/api/education/comparison/university/${universityIds[0]}/note`).set('x-csrf-token', token).send({ note: 'Compare location and programme-specific costs.' })).body).toEqual({ note: 'Compare location and programme-specific costs.' });
    expect((await first.patch(`/api/education/comparison/program/${publishedProgramId}/note`).set('x-csrf-token', token).send({ note: 'Check the current language evidence.' })).status).toBe(200);
    expect((await first.patch(`/api/education/comparison/scholarship/${publishedScholarshipId}/note`).set('x-csrf-token', token).send({ note: 'Confirm current-cycle details.' })).status).toBe(200);
    expect((await first.patch(`/api/education/comparison/scholarship/${publishedScholarshipId}/note`).set('x-csrf-token', token).send({ note: 'x'.repeat(2001) })).status).toBe(400);

    const ownerItems = await first.get('/api/education/comparison');
    expect(ownerItems.status).toBe(200);
    expect(ownerItems.body.universities).toHaveLength(4);
    expect(ownerItems.body.universities).toContainEqual({ id: universityIds[0], note: 'Compare location and programme-specific costs.' });
    expect(ownerItems.body.programs).toEqual([{ id: publishedProgramId, note: 'Check the current language evidence.' }]);
    expect(ownerItems.body.scholarships).toEqual([{ id: publishedScholarshipId, note: 'Confirm current-cycle details.' }]);
    expect((await second.get('/api/education/comparison')).body).toEqual({ universities: [], programs: [], scholarships: [] });
    const otherToken = await csrf(second);
    expect((await second.patch(`/api/education/comparison/university/${universityIds[0]}/note`).set('x-csrf-token', otherToken).send({ note: 'Private data' })).status).toBe(404);
    expect((await second.delete(`/api/education/comparison/university/${universityIds[0]}`).set('x-csrf-token', otherToken)).status).toBe(204);
    expect((await first.get('/api/education/comparison')).body.universities).toHaveLength(4);

    expect((await first.delete(`/api/education/comparison/university/${universityIds[0]}`).set('x-csrf-token', token)).status).toBe(204);
    expect((await first.delete('/api/education/comparison/program').set('x-csrf-token', token)).status).toBe(204);
    expect((await first.delete('/api/education/comparison/scholarship').set('x-csrf-token', token)).status).toBe(204);
    const remaining = await first.get('/api/education/comparison');
    expect(remaining.body.universities).toHaveLength(3);
    expect(remaining.body.universities.map((item: { id: string }) => item.id)).not.toContain(universityIds[0]);
    expect(remaining.body.programs).toEqual([]);
    expect(remaining.body.scholarships).toEqual([]);
  });
});
