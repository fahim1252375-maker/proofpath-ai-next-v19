import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { closeDatabase, pool } from '../db/index.js';
import { createApp } from '../src/app.js';

const app = createApp();
const title = `PP_TEST public filters ${Date.now()}`;
let scholarshipId = '';
let universityId = '';
let programmeId = '';
let scholarshipSourceId = '';
let universitySourceId = '';
let programmeSourceId = '';

beforeAll(async () => {
  const scholarship = await pool.query(
    "INSERT INTO scholarships(title,organization,country_code,degree_level,funding_coverage,deadline,application_url,entry_year,status,verification_status) VALUES($1,'Filter test provider','GB','Masters','Full tuition support','2099-01-01','https://example.invalid/award',2099,'in_review','unverified') RETURNING id",
    [title],
  );
  scholarshipId = scholarship.rows[0].id;
  const university = await pool.query(
    "INSERT INTO universities(official_name,country_code,city,institution_type,status,verification_status) VALUES($1,'FI','Helsinki','public university','in_review','unverified') RETURNING id",
    [`${title} University`],
  );
  universityId = university.rows[0].id;
  const universitySource = await pool.query(
    "INSERT INTO university_sources(university_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://example.invalid/university','Synthetic catalogue test source','official','officially_verified',now(),'permitted') RETURNING id",
    [universityId],
  );
  universitySourceId = universitySource.rows[0].id;
  await pool.query(
    "INSERT INTO catalogue_source_reviews(education_source_id,outcome,checked_at,next_review_at,evidence_note,snapshot_sha256) VALUES($1,'verified',now(),now()+interval '30 days','PRIVATE_TEST_REVIEW_NOTE',$2)",
    [universitySourceId, 'a'.repeat(64)],
  );
  await pool.query(
    "INSERT INTO intelligence_source_snapshots(education_source_id,snapshot_sha256,changed_from_previous,change_summary) VALUES($1,$2,false,'PRIVATE_TEST_CHANGE_NOTE')",
    [universitySourceId, 'b'.repeat(64)],
  );
  for (const [field, value] of [['official_name', `${title} University`], ['country_code', 'FI'], ['recognition_status', 'Test fixture only']]) {
    await pool.query(
      "INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())",
      [universityId, universitySource.rows[0].id, field, value],
    );
  }
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [universityId]);
  const programme = await pool.query(
    "INSERT INTO academic_programs(university_id,official_title,degree_level,subject,duration_months,tuition_amount,tuition_currency,tuition_period,teaching_language,application_url,status,verification_status) VALUES($1,$2,'Bachelor','Computer Science',36,9000,'EUR','year','English','https://example.invalid/apply','in_review','unverified') RETURNING id",
    [universityId, `${title} Computer Science`],
  );
  programmeId = programme.rows[0].id;
  const programmeSource = await pool.query(
    "INSERT INTO university_sources(program_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://example.invalid/programme','Synthetic programme test source','official','officially_verified',now(),'permitted') RETURNING id",
    [programmeId],
  );
  programmeSourceId = programmeSource.rows[0].id;
  for (const [field, value] of [['official_title', `${title} Computer Science`], ['degree_level', 'Bachelor'], ['requirements', 'Test fixture requirements'], ['applicant_country_eligibility', 'Test fixture only'], ['teaching_language', 'English'], ['application_url', 'https://example.invalid/apply']]) {
    await pool.query(
      "INSERT INTO education_field_evidence(program_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())",
      [programmeId, programmeSource.rows[0].id, field, value],
    );
  }
  await pool.query("INSERT INTO admission_requirements(program_id,source_id,requirement_type,label,value_text,entry_year,verification_status) VALUES($1,$2,'required','Synthetic entry requirement','Fixture-only requirement',2099,'officially_verified')", [programmeId, programmeSourceId]);
  await pool.query("UPDATE academic_programs SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [programmeId]);
  const source = await pool.query(
    "INSERT INTO scholarship_sources(scholarship_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://example.invalid/award','Synthetic filter test source','official','officially_verified',now(),'permitted') RETURNING id",
    [scholarshipId],
  );
  const sourceId = source.rows[0].id;
  scholarshipSourceId = sourceId;
  const evidence = [
    ['title', title], ['country_code', 'GB'], ['degree_level', 'Masters'],
    ['funding', 'Full tuition support'], ['application_url', 'https://example.invalid/award'],
    ['deadline', '2099-01-01'], ['applicant_country_eligibility', 'Bangladesh applicants may apply'],
  ];
  for (const [field, value] of evidence) {
    await pool.query(
      "INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2099,'officially_verified',now())",
      [scholarshipId, sourceId, field, value],
    );
  }
  await pool.query("INSERT INTO scholarship_requirements(scholarship_id,source_id,requirement_type,label,value_text,entry_year,verification_status) VALUES($1,$2,'required','Synthetic award condition','Fixture-only condition',2099,'officially_verified')", [scholarshipId, scholarshipSourceId]);
  const track = await pool.query(
    "INSERT INTO scholarship_tracks(scholarship_id,track_name,degree_level,source_id,source_checked_at) VALUES($1,'Masters track','masters',$2,now()) RETURNING id",
    [scholarshipId, sourceId],
  );
  const rule = await pool.query(
    "INSERT INTO catalogue_eligibility_rules(scholarship_track_id,rule_type,operator,value_state,value_json,value_text,source_family,scholarship_source_id,verification_status,checked_at,academic_year) VALUES($1,'citizenship','one_of','known','{\"countries\":[\"BD\"]}'::jsonb,'Bangladesh applicants','scholarship',$2,'officially_verified',now(),'2099') RETURNING id",
    [track.rows[0].id, sourceId],
  );
  await pool.query(
    "INSERT INTO catalogue_eligibility_countries(rule_id,country_code,treatment) VALUES($1,'BD','included')",
    [rule.rows[0].id],
  );
  await pool.query(
    "UPDATE scholarships SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1",
    [scholarshipId],
  );
});

afterAll(async () => {
  if (universityId) await pool.query('DELETE FROM universities WHERE id=$1', [universityId]);
  if (scholarshipId) await pool.query('DELETE FROM scholarships WHERE id=$1', [scholarshipId]);
  await closeDatabase();
});

describe('public scholarship search filters', () => {
  it('filters recorded funding and requires current official country inclusion without an explicit exclusion', async () => {
    const funding = await request(app).get('/api/scholarships?funding=tuition');
    expect(funding.status).toBe(200);
    expect(funding.body.scholarships.some((row: { id: string }) => row.id === scholarshipId)).toBe(true);

    const included = await request(app).get('/api/scholarships?applicantCountry=BD&sort=title');
    expect(included.status).toBe(200);
    expect(included.body.scholarships.some((row: { id: string }) => row.id === scholarshipId)).toBe(true);

    const otherCountry = await request(app).get('/api/scholarships?applicantCountry=US');
    expect(otherCountry.body.scholarships.some((row: { id: string }) => row.id === scholarshipId)).toBe(false);

    const sourceId = (await pool.query('SELECT id FROM scholarship_sources WHERE scholarship_id=$1', [scholarshipId])).rows[0].id;
    const trackId = (await pool.query('SELECT id FROM scholarship_tracks WHERE scholarship_id=$1', [scholarshipId])).rows[0].id;
    const excludedRule = await pool.query(
      "INSERT INTO catalogue_eligibility_rules(scholarship_track_id,rule_type,operator,value_state,value_json,value_text,source_family,scholarship_source_id,verification_status,checked_at,academic_year) VALUES($1,'residency','none_of','known','{\"countries\":[\"BD\"]}'::jsonb,'Bangladesh residents excluded','scholarship',$2,'officially_verified',now(),'2099') RETURNING id",
      [trackId, sourceId],
    );
    await pool.query(
      "INSERT INTO catalogue_eligibility_countries(rule_id,country_code,treatment) VALUES($1,'BD','excluded')",
      [excludedRule.rows[0].id],
    );
    const conflict = await request(app).get('/api/scholarships?applicantCountry=BD');
    expect(conflict.body.scholarships.some((row: { id: string }) => row.id === scholarshipId)).toBe(false);
  });
});

describe('public university and academic programme catalogue filters', () => {
  it('searches and filters published universities by name, city, country and institution type', async () => {
    const query = new URLSearchParams({ q: title, city: 'hels', country: 'FI', type: 'public', limit: '1', offset: '0' });
    const response = await request(app).get(`/api/education/universities?${query}`);
    expect(response.status).toBe(200);
    expect(response.body.universities).toHaveLength(1);
    expect(response.body.universities[0]).toMatchObject({ id: universityId, city: 'Helsinki', institution_type: 'public university', verification_status: 'officially_verified' });
    expect((await request(app).get(`/api/education/universities?${new URLSearchParams({ q: title, type: 'private' })}`)).body.universities).toHaveLength(0);
  });

  it('searches programmes by name and applies teaching-language filters and supported sort fields', async () => {
    const query = new URLSearchParams({ q: title, language: 'english', currency: 'eur', country: 'FI', degree: 'Bachelor', subject: 'Computer', sort: 'tuition', limit: '1' });
    const response = await request(app).get(`/api/education/programs?${query}`);
    expect(response.status).toBe(200);
    expect(response.body.programs).toHaveLength(1);
    expect(response.body.programs[0]).toMatchObject({ id: programmeId, university_id: universityId, teaching_language: 'English', duration_months: 36 });
    expect((await request(app).get(`/api/education/programs?${new URLSearchParams({ q: title, language: 'French' })}`)).body.programs).toHaveLength(0);
    expect((await request(app).get(`/api/education/programs?${new URLSearchParams({ q: title, currency: 'USD' })}`)).body.programs).toHaveLength(0);
  });

  it('keeps detail relationships published-only and returns supported language and institution fields', async () => {
    const university = await request(app).get(`/api/education/universities/${universityId}`);
    expect(university.status).toBe(200);
    expect(university.body.university.institution_type).toBe('public university');
    expect(university.body.programs).toHaveLength(1);
    expect(university.body.programs[0]).toMatchObject({ id: programmeId, teaching_language: 'English' });
    const programme = await request(app).get(`/api/education/programs/${programmeId}`);
    expect(programme.status).toBe(200);
    expect(programme.body.program).toMatchObject({ university_id: universityId, teaching_language: 'English' });
  });

  it('builds public Evidence Passports from stored lineage without exposing reviewer notes', async () => {
    const university = await request(app).get(`/api/education/universities/${universityId}`);
    const source = university.body.sources[0];
    expect(source).toMatchObject({
      id: universitySourceId,
      latest_review_outcome: 'verified',
      review_snapshot_sha256: 'a'.repeat(64),
      latest_snapshot_sha256: 'b'.repeat(64),
      changed_from_previous: false,
    });
    expect(university.body.evidence[0]).toMatchObject({ source_id: universitySourceId, source_organization: null, source_type: 'official' });
    expect(JSON.stringify(university.body)).not.toContain('PRIVATE_TEST_REVIEW_NOTE');
    expect(JSON.stringify(university.body)).not.toContain('PRIVATE_TEST_CHANGE_NOTE');
    expect(JSON.stringify(university.body)).not.toContain('reviewed_by');

    const programme = await request(app).get(`/api/education/programs/${programmeId}`);
    expect(programme.body.requirements[0]).toMatchObject({ source_id: programmeSourceId, source_url: 'https://example.invalid/programme' });
    expect(programme.body.sources[0]).toHaveProperty('latest_snapshot_sha256', null);

    const scholarship = await request(app).get(`/api/scholarships/${scholarshipId}`);
    expect(scholarship.body.requirements[0]).toMatchObject({ source_id: scholarshipSourceId, source_url: 'https://example.invalid/award' });
    expect(scholarship.body.evidence[0]).toMatchObject({ source_id: scholarshipSourceId, source_type: 'official' });
  });
});
