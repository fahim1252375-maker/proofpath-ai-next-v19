import 'dotenv/config';
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { closeDatabase, pool } from '../db/index.js';

process.env.AI_PROVIDER = 'openai';
process.env.AI_API_KEY = 'slice41-test-key';
process.env.AI_MODEL = 'slice41-test-model';
process.env.AI_MAX_RETRIES = '0';
process.env.COOKIE_SECURE = 'false';
process.env.NODE_ENV = 'test';

let app: any;
let provider: Server;
let agent: any;
let otherAgent: any;
let adminAgent: any;
let studentId = '';
let otherId = '';
let adminId = '';
let programId = '';
let sourceId = '';
let pathfinderReminderTaskId = '';
const suffix = Date.now();
const studentEmail = `slice41-${suffix}@proofpath.invalid`;
const otherEmail = `slice41-other-${suffix}@proofpath.invalid`;
const adminEmail = `slice41-admin-${suffix}@proofpath.invalid`;
const password = 'Slice41-test-password-123';

async function csrf(client: any) { const response = await client.get('/api/auth/csrf'); expect(response.status).toBe(200); return response.body.csrfToken as string; }
async function register(client: any, email: string) { const token = await csrf(client); const response = await client.post('/api/auth/register').set('x-csrf-token', token).send({ email, password, termsAccepted: true }); expect(response.status).toBe(201); return String(response.body.user.id); }

beforeAll(async () => {
  provider = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end('event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Grounded answer"}\n\nevent: response.completed\ndata: {"type":"response.completed","response":{"id":"resp_slice41","usage":{"input_tokens":14,"output_tokens":3,"total_tokens":17}}}\n\n'); });
  await new Promise<void>(resolve => provider.listen(0, '127.0.0.1', resolve));
  const address = provider.address(); if (!address || typeof address === 'string') throw new Error('Provider did not bind');
  process.env.AI_BASE_URL = `http://127.0.0.1:${address.port}/v1`;
  const module = await import('../src/app.js'); app = module.createApp(); agent = request.agent(app); otherAgent = request.agent(app); adminAgent = request.agent(app);
  studentId = await register(agent, studentEmail); otherId = await register(otherAgent, otherEmail);
  adminId = await register(adminAgent, adminEmail);
  await pool.query("UPDATE users SET role='admin' WHERE id=$1", [adminId]);

  const org = await pool.query('INSERT INTO organizations(name,website_url) VALUES($1,$2) RETURNING id', [`Slice 4.1 University ${suffix}`, 'https://slice41.invalid']);
  const opportunity = await pool.query("INSERT INTO opportunities(organization_id,title,summary,category,country_code,degree_level,subject,status,verification_status,created_by) VALUES($1,$2,'Published grounded record for testing','Education','GB','Bachelor','Computer Science','published','reviewed',$3) RETURNING id", [org.rows[0].id, `Published Computer Science ${suffix}`, studentId]);
  await pool.query("INSERT INTO opportunity_sources(opportunity_id,url,title,source_type,checked_at) VALUES($1,'https://slice41.invalid/published','Published official source','official',now())", [opportunity.rows[0].id]);
  await pool.query("INSERT INTO opportunities(title,summary,category,country_code,degree_level,subject,status,verification_status,created_by) VALUES($1,'Candidate must never be retrieved','Education','GB','Bachelor','Computer Science','in_review','unverified',$2)", [`Candidate Computer Science ${suffix}`, studentId]);

  const university = await pool.query("INSERT INTO universities(official_name,country_code,website_url,status,verification_status,created_by) VALUES($1,'GB','https://slice41.invalid','in_review','unverified',$2) RETURNING id", [`Verified University ${suffix}`, studentId]);
  const universitySource = await pool.query("INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,checked_at) VALUES($1,'https://slice41.invalid/university','University official source','Slice 4.1 University','official','officially_verified',now()) RETURNING id", [university.rows[0].id]);
  await pool.query("INSERT INTO education_field_evidence(university_id,field_name,field_value,source_id,verification_status,checked_at) VALUES($1,'official_name',$2,$3,'officially_verified',now()),($1,'country_code','GB',$3,'officially_verified',now()),($1,'recognition_status','Official regulator corroborated',$3,'officially_verified',now())", [university.rows[0].id, `Verified University ${suffix}`, universitySource.rows[0].id]);
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [university.rows[0].id]);
  const program = await pool.query("INSERT INTO academic_programs(university_id,official_title,degree_level,subject,duration_months,tuition_amount,tuition_currency,tuition_period,application_url,entry_year,status,verification_status,created_by) VALUES($1,'BSc Computer Science','Bachelor','Computer Science',36,39700,'GBP','year','https://slice41.invalid/apply',2027,'in_review','unverified',$2) RETURNING id", [university.rows[0].id, studentId]); programId = String(program.rows[0].id);
  const programSource = await pool.query("INSERT INTO university_sources(program_id,url,title,official_organization,source_type,freshness_status,checked_at) VALUES($1,'https://slice41.invalid/program','Programme official source','Slice 4.1 University','official','officially_verified',now()) RETURNING id", [programId]); sourceId = String(programSource.rows[0].id);
  await pool.query("INSERT INTO education_field_evidence(program_id,field_name,field_value,source_id,entry_year,verification_status,checked_at) VALUES($1,'official_title','BSc Computer Science',$2,2027,'officially_verified',now()),($1,'degree_level','Bachelor',$2,2027,'officially_verified',now()),($1,'requirements','IELTS 6.5',$2,2027,'officially_verified',now()),($1,'applicant_country_eligibility','GB and international applicants',$2,2027,'officially_verified',now()),($1,'application_url','https://slice41.invalid/apply',$2,2027,'officially_verified',now())", [programId, sourceId]);
  await pool.query("INSERT INTO admission_requirements(program_id,source_id,requirement_type,label,value_number,unit,entry_year,verification_status) VALUES($1,$2,'required','IELTS 6.5',6.5,'band',2027,'officially_verified')", [programId, sourceId]);
  await pool.query("UPDATE academic_programs SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [programId]);
  await pool.query("UPDATE user_preferences SET reminder_days=ARRAY[1],deadline_alerts=true,scholarship_alerts=true,source_freshness_alerts=true WHERE user_id=$1", [studentId]);
  await pool.query("INSERT INTO application_tasks(user_id,title,due_at) VALUES($1,'Review Slice 4.1 application',now()+interval '23 hours')", [studentId]);
  const reminderTask = await pool.query("INSERT INTO pathfinder_tasks(user_id,stage_key,stage_order,title,due_date) VALUES($1,'pathfinder.stage.01',1,'Prepare Pathfinder checklist',(current_date+1)) RETURNING id", [studentId]); pathfinderReminderTaskId = String(reminderTask.rows[0].id);
});

afterAll(async () => { await pool.query('DELETE FROM users WHERE id IN ($1,$2,$3)', [studentId, otherId, adminId]); await pool.query('DELETE FROM organizations WHERE name=$1', [`Slice 4.1 University ${suffix}`]); await pool.query('DELETE FROM universities WHERE official_name=$1', [`Verified University ${suffix}`]); await closeDatabase(); await new Promise<void>(resolve => provider.close(() => resolve())); });

describe('Slice 4.1 grounded intelligence integration', () => {
  it('retrieves published records with citations and excludes candidate records', async () => {
    const { retrieveGroundedContext } = await import('../src/modules/copilot/grounding.js');
    const records = await retrieveGroundedContext('Computer Science');
    expect(records.some(record => record.title.includes(`Published Computer Science ${suffix}`))).toBe(true);
    expect(records.some(record => record.title.includes(`Candidate Computer Science ${suffix}`))).toBe(false);
    expect(records.every(record => record.citation.url.startsWith('https://'))).toBe(true);
  });

  it('persists grounded citations and verification metadata in Copilot messages', async () => {
    const conversation = await agent.post('/api/copilot/conversations').set('x-csrf-token', await csrf(agent)).send({}); expect(conversation.status).toBe(201);
    const response = await agent.post(`/api/copilot/conversations/${conversation.body.conversation.id}/messages/stream`).set('x-csrf-token', await csrf(agent)).send({ content: 'Computer Science' });
    expect(response.status).toBe(200); const stored = await pool.query("SELECT citations FROM messages WHERE conversation_id=$1 AND role='assistant'", [conversation.body.conversation.id]); expect(stored.rows[0].citations.length).toBeGreaterThan(0); expect(stored.rows[0].citations[0]).toHaveProperty('checkedAt');
  });

  it('does not store a preference-fit run when the student has no preferences', async () => {
    const response = await agent.post('/api/intelligence/matches/run').set('x-csrf-token', await csrf(agent)).send({});
    expect(response.status).toBe(201);
    expect(response.body.storedRuns).toBe(0);
    expect(response.body.matches.find((match: any) => match.id === programId)?.score).toBeNull();
    const stored = await pool.query('SELECT count(*)::int AS count FROM intelligence_match_runs WHERE user_id=$1', [studentId]);
    expect(stored.rows[0].count).toBe(0);
  });

  it('stores explainable match runs and conservative unknown eligibility', async () => {
    const response = await agent.post('/api/intelligence/matches/run').set('x-csrf-token', await csrf(agent)).send({ countryCode: 'GB', degreeLevel: 'Bachelor', subject: 'Computer', entryYear: 2027 });
    expect(response.status).toBe(201); expect(response.body.matches.some((match: any) => match.id === programId)).toBe(true);
    const match = response.body.matches.find((item: any) => item.id === programId);
    expect(match.eligibilityStatus).toBe('unknown');
    expect(match.requirementChecks[0]).toMatchObject({ label: 'IELTS 6.5', sourceId, sourceUrl: 'https://slice41.invalid/program', sourceTitle: 'Programme official source' });
    expect(match.source_sha256).toBeNull();
    const stored = await pool.query("SELECT score,eligibility_status,breakdown FROM intelligence_match_runs WHERE user_id=$1 AND subject_id=$2 ORDER BY created_at DESC LIMIT 1", [studentId, programId]); expect(stored.rows[0].breakdown).toHaveProperty('breakdown'); expect(stored.rows[0].eligibility_status).toBe('unknown'); expect(stored.rows[0].breakdown).toHaveProperty('preferenceFit');
  });

  it('detects source changes, queues review and protects admin endpoints', async () => {
    expect((await agent.get('/api/admin/intelligence/research-queue')).status).toBe(403);
    expect((await adminAgent.get('/api/admin/intelligence/research-queue')).status).toBe(200);
    const first = await adminAgent.post('/api/admin/intelligence/source-snapshots').set('x-csrf-token', await csrf(adminAgent)).send({ sourceFamily: 'education', sourceId, snapshotSha256: 'a'.repeat(64), changeSummary: 'Initial snapshot' }); expect(first.status).toBe(201); expect(first.body.changed).toBe(false);
    const second = await adminAgent.post('/api/admin/intelligence/source-snapshots').set('x-csrf-token', await csrf(adminAgent)).send({ sourceFamily: 'education', sourceId, snapshotSha256: 'b'.repeat(64), changeSummary: 'Changed source' }); expect(second.status).toBe(201); expect(second.body.changed).toBe(true);
    const source = await pool.query('SELECT freshness_status FROM university_sources WHERE id=$1', [sourceId]); expect(source.rows[0].freshness_status).toBe('official_source_not_recent');
  });

  it('deduplicates private alerts and preserves owner isolation', async () => {
    const first = await agent.post('/api/intelligence/alerts/run').set('x-csrf-token', await csrf(agent)).send({}); const second = await agent.post('/api/intelligence/alerts/run').set('x-csrf-token', await csrf(agent)).send({}); expect(first.status).toBe(201); expect(second.status).toBe(201); expect(first.body.created).toBeGreaterThan(0); expect(second.body.created).toBe(0);
    const pathfinderNotice = await pool.query("SELECT title,body,notification_key FROM notifications WHERE user_id=$1 AND notification_key LIKE $2", [studentId, `pathfinder:task:${pathfinderReminderTaskId}:%`]); expect(pathfinderNotice.rows).toHaveLength(1); expect(pathfinderNotice.rows[0].title).toBe('Pathfinder task reminder'); expect(pathfinderNotice.rows[0].body).toContain('Prepare Pathfinder checklist');
    const own = await agent.get('/api/intelligence/alerts'); const other = await otherAgent.get('/api/intelligence/alerts'); expect(own.body.notifications.length).toBeGreaterThan(0); expect(other.body.notifications.length).toBe(0);
  });
});
