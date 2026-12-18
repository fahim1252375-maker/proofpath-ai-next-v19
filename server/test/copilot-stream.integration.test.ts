import 'dotenv/config';
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { closeDatabase, pool } from '../db/index.js';

process.env.AI_PROVIDER = 'openai';
process.env.AI_API_KEY = 'test-only-key';
process.env.AI_MODEL = 'test-model';
process.env.AI_MAX_RETRIES = '0';
process.env.COOKIE_SECURE = 'false';
process.env.NODE_ENV = 'test';

let mockProvider: Server;
let app: any;
const email = `copilot-stream-${Date.now()}@proofpath.invalid`;
const password = 'Disposable-stream-test-Password-72';
const fixtureName = `PP_TEST grounded Copilot ${Date.now()}`;
let universityId = '';
let agent: any;
let userId = '';
const providerBodies: string[] = [];

async function csrf() {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return response.body.csrfToken as string;
}

beforeAll(async () => {
  mockProvider = createServer((req, res) => {
    if (req.url !== '/v1/responses' || req.method !== 'POST') {
      res.writeHead(404).end();
      return;
    }
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      providerBodies.push(body);
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Mock "}\n\n');
      res.write('event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"stream"}\n\n');
      res.end('event: response.completed\ndata: {"type":"response.completed","response":{"id":"resp_mock","usage":{"input_tokens":20,"output_tokens":3,"total_tokens":23}}}\n\n');
    });
  });
  await new Promise<void>(resolve => mockProvider.listen(0, '127.0.0.1', resolve));
  const address = mockProvider.address();
  if (!address || typeof address === 'string') throw new Error('Mock provider did not bind');
  process.env.AI_BASE_URL = `http://127.0.0.1:${address.port}/v1`;
  const module = await import('../src/app.js');
  app = module.createApp();
  agent = request.agent(app);
  await pool.query('SELECT 1');
  const university = await pool.query("INSERT INTO universities(official_name,country_code,city,institution_type,status,verification_status) VALUES($1,'FI','Helsinki','public university','in_review','unverified') RETURNING id", [`${fixtureName} University`]);
  universityId = university.rows[0].id;
  const source = await pool.query("INSERT INTO university_sources(university_id,url,title,official_organization,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://copilot.example.invalid/university','Synthetic official Copilot fixture source','Synthetic University','official','officially_verified',now(),'permitted') RETURNING id", [universityId]);
  for (const [field, value] of [['official_name', `${fixtureName} University`], ['country_code', 'FI'], ['recognition_status', 'Synthetic test fixture']]) await pool.query("INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [universityId, source.rows[0].id, field, value]);
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [universityId]);
});

afterAll(async () => {
  await pool.query('DELETE FROM audit_events WHERE target_id IN (SELECT id FROM users WHERE email=$1)', [email]);
  await pool.query('DELETE FROM users WHERE email=$1', [email]);
  if (universityId) await pool.query('DELETE FROM universities WHERE id=$1', [universityId]);
  await closeDatabase();
  await new Promise<void>(resolve => mockProvider.close(() => resolve()));
});

describe('OpenAI Responses Copilot stream', () => {
  it('retrieves a published source with MCP-backed full-text search, streams mocked Responses output and logs usage', async () => {
    const token = await csrf();
    const created = await agent.post('/api/auth/register').set('x-csrf-token', token).send({ email, password, termsAccepted: true });
    expect(created.status).toBe(201);
    userId = created.body.user.id as string;
    await pool.query("INSERT INTO pathfinder_preferences(user_id,degree_level,subject,preferred_countries,funding_needed,current_step) VALUES($1,'Bachelor','PRIVATE_PROFILE_MARKER','[\"GB\"]'::jsonb,true,'preferences')", [userId]);
    const conversation = await agent.post('/api/copilot/conversations').set('x-csrf-token', await csrf()).send({});
    expect(conversation.status).toBe(201);
    const response = await agent.post(`/api/copilot/conversations/${conversation.body.conversation.id}/messages/stream`).set('x-csrf-token', await csrf()).send({ content: `Tell me about ${fixtureName} University` });
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/event-stream');
    expect(response.text).toContain('Mock ');
    expect(response.text).toContain('stream');
    expect(response.text).toContain('response.citations');
    expect(response.text).toContain('https://copilot.example.invalid/university');
    expect(response.text).toContain('postgresql_full_text');
    expect(response.text).toContain('response.completed');
    expect(providerBodies).toHaveLength(1);
    expect(providerBodies[0]).not.toContain('PRIVATE_PROFILE_MARKER');
    const usage = await pool.query('SELECT provider,model,input_tokens,output_tokens,status FROM ai_usage_events WHERE user_id=(SELECT id FROM users WHERE email=$1)', [email]);
    expect(usage.rows).toEqual([{ provider: 'openai', model: 'test-model', input_tokens: 20, output_tokens: 3, status: 'completed' }]);
  });
});
