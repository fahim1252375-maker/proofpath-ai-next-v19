import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { closeDatabase, pool } from '../db/index.js';
import { createApp } from '../src/app.js';
import { retrieveGroundedContext } from '../src/modules/copilot/grounding.js';

const app = createApp();
const agent = request.agent(app);
const suffix = Date.now();
const studentEmail = `mcp-catalogue-${suffix}@proofpath.invalid`;
const password = 'Disposable-mcp-student-Password-72';
const fixtureName = `PP_TEST Northstar ${suffix}`;
let universityId = '';
let unpublishedUniversityId = '';
let programmeIds: string[] = [];
let scholarshipId = '';

async function csrf() {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  const token = response.body.csrfToken as string;
  const cookies = response.headers['set-cookie'];
  const cookieValues = Array.isArray(cookies) ? cookies : [cookies];
  expect(cookieValues.some(value => value.startsWith(`pp_csrf=${token};`))).toBe(true);
  return token;
}

async function callTool(name: string, args: Record<string, unknown> = {}) {
  return agent.post('/api/mcp').set('x-csrf-token', await csrf()).send({ jsonrpc: '2.0', id: `${name}-${Date.now()}`, method: 'tools/call', params: { name, arguments: args } });
}

async function callModern(method: string, params: Record<string, unknown> = {}, toolName?: string) {
  const requestBuilder = agent.post('/api/mcp')
    .set('x-csrf-token', await csrf())
    .set('MCP-Protocol-Version', '2026-07-28')
    .set('Mcp-Method', method);
  if (toolName) requestBuilder.set('Mcp-Name', toolName);
  return requestBuilder.send({
    jsonrpc: '2.0',
    id: `modern-${method}-${Date.now()}`,
    method,
    params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientInfo': { name: 'ProofPath QA', version: '1.0.0' }, 'io.modelcontextprotocol/clientCapabilities': {} } },
  });
}

beforeAll(async () => {
  await pool.query('SELECT 1');
  const university = await pool.query("INSERT INTO universities(official_name,country_code,city,institution_type,status,verification_status,website_url) VALUES($1,'FI','Helsinki','public university','in_review','unverified','https://northstar.example.invalid') RETURNING id", [`${fixtureName} University`]);
  universityId = university.rows[0].id;
  const universitySource = await pool.query("INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://northstar.example.invalid/about','Northstar official university page','Northstar University','official','officially_verified',now(),'permitted') RETURNING id", [universityId]);
  for (const [field, value] of [['official_name', `${fixtureName} University`], ['country_code', 'FI'], ['recognition_status', 'Synthetic MCP integration fixture']]) await pool.query("INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [universityId, universitySource.rows[0].id, field, value]);
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [universityId]);

  for (const [title, currency, amount] of [[`${fixtureName} Computer Science Bachelor`, 'EUR', 12000], [`${fixtureName} Data Science Master`, 'USD', 14000]] as const) {
    const programme = await pool.query("INSERT INTO academic_programs(university_id,official_title,degree_level,subject,duration_months,tuition_amount,tuition_currency,tuition_period,teaching_language,application_url,status,verification_status) VALUES($1,$2,$3,$4,36,$5,$6,'year','English','https://northstar.example.invalid/apply','in_review','unverified') RETURNING id", [universityId, title, title.includes('Master') ? 'Masters' : 'Bachelor', title.includes('Data') ? 'Data Science' : 'Computer Science', amount, currency]);
    const programmeId = programme.rows[0].id as string;
    programmeIds.push(programmeId);
    const programmeSource = await pool.query("INSERT INTO university_sources(program_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,$2,$3,'Northstar University','official','officially_verified',now(),'permitted') RETURNING id", [programmeId, `https://northstar.example.invalid/programmes/${programmeId}`, `${title} official programme page`]);
    for (const [field, value] of [['official_title', title], ['degree_level', title.includes('Master') ? 'Masters' : 'Bachelor'], ['requirements', 'Synthetic fixture requirements'], ['applicant_country_eligibility', 'Synthetic fixture only'], ['teaching_language', 'English'], ['application_url', 'https://northstar.example.invalid/apply']]) await pool.query("INSERT INTO education_field_evidence(program_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [programmeId, programmeSource.rows[0].id, field, value]);
    await pool.query("UPDATE academic_programs SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [programmeId]);
  }

  const scholarship = await pool.query("INSERT INTO scholarships(title,organization,country_code,degree_level,subject,summary,funding_coverage,deadline,application_url,entry_year,status,verification_status,published_at) VALUES($1,'Northstar Foundation','FI','Masters','Computer Science','Synthetic QA award.','Tuition coverage','2099-01-01','https://northstar.example.invalid/award',2099,'in_review','unverified',now()) RETURNING id", [`${fixtureName} Award`]);
  scholarshipId = scholarship.rows[0].id;
  const scholarshipSource = await pool.query("INSERT INTO scholarship_sources(scholarship_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://northstar.example.invalid/award','Northstar official award page','Northstar Foundation','official','officially_verified',now(),'permitted') RETURNING id", [scholarshipId]);
  for (const [field, value] of [['title', `${fixtureName} Award`], ['country_code', 'FI'], ['degree_level', 'Masters'], ['funding', 'Tuition coverage'], ['application_url', 'https://northstar.example.invalid/award'], ['deadline', '2099-01-01'], ['applicant_country_eligibility', 'Synthetic QA only']]) await pool.query("INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2099,'officially_verified',now())", [scholarshipId, scholarshipSource.rows[0].id, field, value]);
  await pool.query("UPDATE scholarships SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [scholarshipId]);

  const unpublished = await pool.query("INSERT INTO universities(official_name,country_code,status,verification_status) VALUES($1,'FI','in_review','unverified') RETURNING id", [`${fixtureName} Private Candidate`]);
  unpublishedUniversityId = unpublished.rows[0].id;
  await pool.query("INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://private.example.invalid','Private candidate only','Private candidate only','official','unverified',now(),'permitted')", [unpublishedUniversityId]);

  const registrationToken = await csrf();
  const registered = await agent.post('/api/auth/register').set('x-csrf-token', registrationToken).send({ email: studentEmail, password, termsAccepted: true });
  expect(registered.status, JSON.stringify(registered.body)).toBe(201);
});

afterAll(async () => {
  await pool.query('DELETE FROM users WHERE email=$1', [studentEmail]);
  if (universityId) await pool.query('DELETE FROM universities WHERE id=$1', [universityId]);
  if (unpublishedUniversityId) await pool.query('DELETE FROM universities WHERE id=$1', [unpublishedUniversityId]);
  if (scholarshipId) await pool.query('DELETE FROM scholarships WHERE id=$1', [scholarshipId]);
  await closeDatabase();
});

describe('authenticated MCP catalogue tools and grounded retrieval', () => {
  it('rejects anonymous requests and requires CSRF on an authenticated request', async () => {
    expect((await request(app).post('/api/mcp').send({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).status).toBe(401);
    await agent.get('/api/auth/csrf');
    expect((await agent.post('/api/mcp').send({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).status).toBe(403);
  });

  it('discovers the five read-only MCP tools through the authenticated transport', async () => {
    const response = await agent.post('/api/mcp').set('x-csrf-token', await csrf()).send({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    expect(response.status).toBe(200);
    expect(response.body.result.tools.map((tool: { name: string }) => tool.name)).toEqual(['search_universities', 'get_university_details', 'search_programmes', 'compare_programmes', 'search_scholarships']);
  });

  it('supports current stateless discovery and per-request method and tool headers', async () => {
    const discovery = await callModern('server/discover');
    expect(discovery.status).toBe(200);
    expect(discovery.body.result).toMatchObject({
      resultType: 'complete',
      supportedVersions: ['2026-07-28'],
      cacheScope: 'private',
      _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'proofpath-catalogue', version: '1.0.0' } },
    });

    const listed = await callModern('tools/list');
    expect(listed.body.result.resultType).toBe('complete');
    expect(listed.body.result.tools.map((tool: { name: string }) => tool.name)).toContain('search_universities');

    const called = await callModern('tools/call', { name: 'search_universities', arguments: { query: fixtureName } }, 'search_universities');
    expect(called.status).toBe(200);
    expect(called.body.result.resultType).toBe('complete');
    expect(called.body.result.structuredContent.universities.map((row: { id: string }) => row.id)).toContain(universityId);
  });

  it('rejects stateless requests whose routing headers do not match the body', async () => {
    const response = await agent.post('/api/mcp').set('x-csrf-token', await csrf())
      .set('MCP-Protocol-Version', '2026-07-28').set('Mcp-Method', 'tools/call')
      .send({ jsonrpc: '2.0', id: 4, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/headers must match/);
  });

  it('invokes all five tools with published data, permitted source references and safe comparison values', async () => {
    const universities = await callTool('search_universities', { query: fixtureName, country_code: 'fi' });
    expect(universities.status).toBe(200);
    expect(universities.body.result.structuredContent.universities.map((row: { id: string }) => row.id)).toContain(universityId);
    expect(universities.body.result.structuredContent.universities).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: unpublishedUniversityId })]));
    expect(universities.body.result.structuredContent.universities[0].sourceReferences[0]).toMatchObject({ url: 'https://northstar.example.invalid/about', sourceType: 'official', retrievalMethod: 'postgresql_full_text' });

    const details = await callTool('get_university_details', { university_id: universityId });
    expect(details.body.result.structuredContent.university).toMatchObject({ id: universityId, verificationStatus: 'officially_verified' });
    expect(details.body.result.structuredContent.programmes.map((row: { id: string }) => row.id)).toEqual(programmeIds);
    expect(JSON.stringify(details.body)).not.toMatch(/reviewerNotes|auditMetadata|candidate_ingestion_preview/i);

    const programmes = await callTool('search_programmes', { query: 'What computer science courses are at Northstar University?', country_code: 'FI', degree_level: 'Bachelor' });
    expect(programmes.body.result.structuredContent.programmes.map((row: { id: string }) => row.id)).toContain(programmeIds[0]);

    const compared = await callTool('compare_programmes', { programme_ids: programmeIds });
    expect(compared.body, JSON.stringify(compared.body)).toHaveProperty('result.structuredContent.programmes');
    expect(compared.body.result.structuredContent.programmes.map((row: { tuition: { amount: string; currency: string } }) => row.tuition.currency)).toEqual(['EUR', 'USD']);
    expect(compared.body.result.structuredContent.comparison.tuitionRule).toContain('no currency conversion');

    const scholarships = await callTool('search_scholarships', { query: 'Northstar award for computer science', country_code: 'FI' });
    const award = scholarships.body.result.structuredContent.scholarships.find((row: { id: string }) => row.id === scholarshipId);
    expect(award).toMatchObject({ deadlineStatus: 'not_past_as_of_retrieval', verificationStatus: 'officially_verified' });
    expect(award.sourceReferences[0]).toMatchObject({ url: 'https://northstar.example.invalid/award', sourceType: 'official' });
  });

  it('uses the same MCP catalogue searches to ground student questions with source metadata', async () => {
    const records = await retrieveGroundedContext(`Please tell me about ${fixtureName} University Computer Science tuition and scholarship award`);
    expect(records.some(record => record.recordType === 'university' && record.recordId === universityId)).toBe(true);
    expect(records.some(record => record.recordType === 'programme' && record.recordId === programmeIds[0])).toBe(true);
    expect(records.some(record => record.recordType === 'scholarship' && record.recordId === scholarshipId)).toBe(true);
    expect(records.every(record => record.citation.url.startsWith('https://') && record.citation.retrieval?.method === 'postgresql_full_text')).toBe(true);
    expect(records.some(record => record.recordId === unpublishedUniversityId)).toBe(false);
  });

  it('excludes published catalogue records with stale or unverified official sources', async () => {
    const source = await pool.query("SELECT id FROM university_sources WHERE university_id=$1 AND source_type='official' ORDER BY created_at LIMIT 1", [universityId]);
    const scholarshipSource = await pool.query("SELECT id FROM scholarship_sources WHERE scholarship_id=$1 AND source_type='official' ORDER BY created_at LIMIT 1", [scholarshipId]);
    expect(source.rows).toHaveLength(1);
    expect(scholarshipSource.rows).toHaveLength(1);
    await pool.query("UPDATE university_sources SET checked_at=now()-interval '400 days' WHERE id=$1", [source.rows[0].id]);
    await pool.query("UPDATE scholarship_sources SET checked_at=now()-interval '400 days' WHERE id=$1", [scholarshipSource.rows[0].id]);
    try {
      const staleResponse = await callTool('search_universities', { query: fixtureName });
      expect(staleResponse.status).toBe(200);
      expect(staleResponse.body.result.structuredContent.universities.map((row: { id: string }) => row.id)).not.toContain(universityId);
      expect((await retrieveGroundedContext(fixtureName)).some(record => record.recordId === universityId)).toBe(false);
      const staleScholarship = await callTool('search_scholarships', { query: fixtureName });
      expect(staleScholarship.status).toBe(200);
      expect(staleScholarship.body.result.structuredContent.scholarships.map((row: { id: string }) => row.id)).not.toContain(scholarshipId);
      expect((await retrieveGroundedContext(fixtureName)).some(record => record.recordType === 'scholarship' && record.recordId === scholarshipId)).toBe(false);
      await pool.query("UPDATE university_sources SET freshness_status='unverified',checked_at=now() WHERE id=$1", [source.rows[0].id]);
      await pool.query("UPDATE scholarship_sources SET freshness_status='unverified',checked_at=now() WHERE id=$1", [scholarshipSource.rows[0].id]);
      const unverifiedResponse = await callTool('search_universities', { query: fixtureName });
      expect(unverifiedResponse.body.result.structuredContent.universities.map((row: { id: string }) => row.id)).not.toContain(universityId);
      const unverifiedScholarship = await callTool('search_scholarships', { query: fixtureName });
      expect(unverifiedScholarship.body.result.structuredContent.scholarships.map((row: { id: string }) => row.id)).not.toContain(scholarshipId);
    } finally {
      await pool.query("UPDATE university_sources SET freshness_status='officially_verified',checked_at=now() WHERE id=$1", [source.rows[0].id]);
      await pool.query("UPDATE scholarship_sources SET freshness_status='officially_verified',checked_at=now() WHERE id=$1", [scholarshipSource.rows[0].id]);
    }
  });

  it('does not mutate catalogue rows while tools execute', async () => {
    const before = await pool.query('SELECT (SELECT count(*) FROM universities WHERE id=$1)::int AS universities,(SELECT count(*) FROM academic_programs WHERE id=ANY($2::uuid[]))::int AS programmes,(SELECT count(*) FROM scholarships WHERE id=$3)::int AS scholarships', [universityId, programmeIds, scholarshipId]);
    await callTool('search_universities', { query: fixtureName });
    await callTool('get_university_details', { university_id: universityId });
    await callTool('search_programmes', { query: fixtureName });
    await callTool('compare_programmes', { programme_ids: programmeIds });
    await callTool('search_scholarships', { query: fixtureName });
    const after = await pool.query('SELECT (SELECT count(*) FROM universities WHERE id=$1)::int AS universities,(SELECT count(*) FROM academic_programs WHERE id=ANY($2::uuid[]))::int AS programmes,(SELECT count(*) FROM scholarships WHERE id=$3)::int AS scholarships', [universityId, programmeIds, scholarshipId]);
    expect(after.rows).toEqual(before.rows);
  });
});
