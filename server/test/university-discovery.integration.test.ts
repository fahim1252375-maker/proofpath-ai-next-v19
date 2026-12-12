import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app = createApp();
const agent = request.agent(app);
const email = `discovery-${Date.now()}@proofpath.invalid`;
const password = 'Disposable-discovery-test-Password-74';
const previousFlag = process.env.UNIVERSITY_DISCOVERY_ENABLED;
const previousKey = process.env.TAVILY_API_KEY;

async function csrf() {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return response.body.csrfToken as string;
}

beforeAll(async () => {
  process.env.UNIVERSITY_DISCOVERY_ENABLED = 'false';
  process.env.TAVILY_API_KEY = '';
  await pool.query('SELECT 1');
  const token = await csrf();
  const created = await agent.post('/api/auth/register').set('x-csrf-token', token).send({ email, password, termsAccepted: true });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
});

afterAll(async () => {
  await pool.query('DELETE FROM users WHERE email=$1', [email]);
  if (previousFlag === undefined) delete process.env.UNIVERSITY_DISCOVERY_ENABLED;
  else process.env.UNIVERSITY_DISCOVERY_ENABLED = previousFlag;
  if (previousKey === undefined) delete process.env.TAVILY_API_KEY;
  else process.env.TAVILY_API_KEY = previousKey;
  await closeDatabase();
});

describe('gated university discovery endpoint', () => {
  it('requires an authenticated session and a CSRF token', async () => {
    expect((await request(app).post('/api/discovery/universities').send({ subject: 'Computer Science' })).status).toBe(401);
    expect((await agent.post('/api/discovery/universities').send({ subject: 'Computer Science' })).status).toBe(403);
  });

  it('returns a safe disabled state when no owner enablement is configured', async () => {
    const response = await agent.post('/api/discovery/universities').set('x-csrf-token', await csrf()).send({ subject: 'Computer Science', degreeLevel: 'Bachelor', countries: ['GB'] });
    expect(response.status).toBe(503);
    expect(response.body.error).toMatchObject({ code: 'DISCOVERY_NOT_CONFIGURED' });
    expect(response.body).not.toHaveProperty('apiKey');
    expect(response.body).not.toHaveProperty('results');
  });
});
