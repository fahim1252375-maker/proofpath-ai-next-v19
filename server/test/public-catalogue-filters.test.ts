import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { closeDatabase, pool } from '../db/index.js';
import { createApp } from '../src/app.js';

const app = createApp();
const title = `PP_TEST public filters ${Date.now()}`;
let scholarshipId = '';

beforeAll(async () => {
  const scholarship = await pool.query(
    "INSERT INTO scholarships(title,organization,country_code,degree_level,funding_coverage,deadline,application_url,entry_year,status,verification_status) VALUES($1,'Filter test provider','GB','Masters','Full tuition support','2099-01-01','https://example.invalid/award',2099,'in_review','unverified') RETURNING id",
    [title],
  );
  scholarshipId = scholarship.rows[0].id;
  const source = await pool.query(
    "INSERT INTO scholarship_sources(scholarship_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://example.invalid/award','Synthetic filter test source','official','officially_verified',now(),'permitted') RETURNING id",
    [scholarshipId],
  );
  const sourceId = source.rows[0].id;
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
