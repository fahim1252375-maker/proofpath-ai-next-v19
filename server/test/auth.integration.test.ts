import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const isolatedAiKeys = ['AI_PROVIDER','AI_API_KEY','OPENAI_API_KEY','AI_MODEL','OPENAI_MODEL','CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN'] as const;
const priorAiEnvironment = new Map(isolatedAiKeys.map(key => [key, process.env[key]]));
for (const key of isolatedAiKeys) process.env[key] = '';

const app = createApp();
const email = `auth-pp-test-${Date.now()}@proofpath.invalid`;
const password = 'Disposable-auth-test-Password-72';
const agent = request.agent(app);

async function csrf() {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  expect(response.body.csrfToken).toEqual(expect.any(String));
  return response.body.csrfToken as string;
}

beforeAll(async () => {
  await pool.query('SELECT 1');
});

afterAll(async () => {
  await pool.query("DELETE FROM audit_events WHERE target_id IN (SELECT id FROM users WHERE email=$1)", [email]);
  await pool.query('DELETE FROM users WHERE email=$1', [email]);
  await closeDatabase();
  for (const [key, value] of priorAiEnvironment) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('Student authentication and CSRF initialization', () => {
  it('initializes CSRF, validates signup, persists the session, rejects duplicate credentials, and logs out', async () => {
    const csrfResponse = await agent.get('/api/auth/csrf');
    expect(csrfResponse.status).toBe(200);
    const token = csrfResponse.body.csrfToken as string;
    const csrfCookies = csrfResponse.headers['set-cookie'];
    const csrfCookieValues = Array.isArray(csrfCookies) ? csrfCookies : [csrfCookies];
    expect(csrfCookieValues.some(value => value.startsWith(`pp_csrf=${token};`))).toBe(true);

    const missingToken = await request(app).post('/api/auth/register').send({ email, password, termsAccepted: true });
    expect(missingToken.status).toBe(403);
    const mismatchedToken = await agent.post('/api/auth/register').set('x-csrf-token', 'wrong-token')
      .send({ email, password, termsAccepted: true });
    expect(mismatchedToken.status).toBe(403);

    const invalidEmail = await agent.post('/api/auth/register').set('x-csrf-token', token)
      .send({ email: 'not-an-email', password, termsAccepted: true });
    expect(invalidEmail.status).toBe(400);
    const invalidPassword = await agent.post('/api/auth/register').set('x-csrf-token', token)
      .send({ email, password: 'short', termsAccepted: true });
    expect(invalidPassword.status).toBe(400);
    const noTerms = await agent.post('/api/auth/register').set('x-csrf-token', token)
      .send({ email, password, termsAccepted: false });
    expect(noTerms.status).toBe(400);

    const created = await agent.post('/api/auth/register').set('x-csrf-token', token)
      .send({ email, password, termsAccepted: true });
    expect(created.status).toBe(201);
    expect(created.body.user.email).toBe(email);
    const createdCookies = created.headers['set-cookie'];
    const setCookies = Array.isArray(createdCookies) ? createdCookies : [createdCookies];
    expect(setCookies.some(value => value.startsWith('pp_session=') && /HttpOnly/i.test(value) && /SameSite=Lax/i.test(value))).toBe(true);
    expect(setCookies.some(value => value.startsWith('pp_csrf=') && /SameSite=Lax/i.test(value))).toBe(true);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);
    expect((await agent.get('/api/auth/me')).body.user.email).toBe(email);
    const copilotStatus = await agent.get('/api/copilot/status');
    expect(copilotStatus.status).toBe(200);
    expect(copilotStatus.body.ai).toMatchObject({ state: 'unconfigured', configured: false, liveInvocation: false });
    const conversation = await agent.post('/api/copilot/conversations').set('x-csrf-token', await csrf()).send({});
    expect(conversation.status).toBe(201);
    const noEvidenceStream = await agent.post(`/api/copilot/conversations/${conversation.body.conversation.id}/messages/stream`).set('x-csrf-token', await csrf()).send({ content: 'Where is PPFixtureQXZ-6cdb23c0-e123-4a59-8f01-57e1099d5ad7 located?' });
    expect(noEvidenceStream.status).toBe(200);
    expect(noEvidenceStream.headers['content-type']).toContain('text/event-stream');
    expect(noEvidenceStream.text).toContain('deterministic_no_evidence');
    expect(noEvidenceStream.text).toContain('"citations":[]');

    const duplicate = await agent.post('/api/auth/register').set('x-csrf-token', await csrf())
      .send({ email, password, termsAccepted: true });
    expect(duplicate.status).toBe(409);

    const wrongPassword = await agent.post('/api/auth/login').set('x-csrf-token', await csrf())
      .send({ email, password: 'Wrong-password-9876' });
    expect(wrongPassword.status).toBe(401);

    const logout = await agent.post('/api/auth/logout').set('x-csrf-token', await csrf()).send({});
    expect(logout.status).toBe(204);
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
    expect((await agent.get('/api/profiles/me')).status).toBe(401);

    const loginAgent = request.agent(app);
    const loginCsrfResponse = await loginAgent.get('/api/auth/csrf');
    const loginCsrf = loginCsrfResponse.body.csrfToken as string;
    const login = await loginAgent.post('/api/auth/login').set('x-csrf-token', loginCsrf).send({ email, password });
    expect(login.status, JSON.stringify(login.body)).toBe(200);
    expect((await loginAgent.get('/api/auth/me')).body.user.email).toBe(email);
    const logoutCsrf = (await loginAgent.get('/api/auth/csrf')).body.csrfToken as string;
    await loginAgent.post('/api/auth/logout').set('x-csrf-token', logoutCsrf).send({});
  });
});
