import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const liveEnabled = process.env.OLLAMA_LIVE_TEST === '1';
const model = (process.env.AI_MODEL ?? '').trim();
if (liveEnabled && !model) throw new Error('Set AI_MODEL to an already-installed Ollama model when OLLAMA_LIVE_TEST=1.');
if (liveEnabled) {
  process.env.AI_PROVIDER = 'ollama';
  process.env.AI_REQUEST_TIMEOUT_MS ??= '120000';
  process.env.AI_MAX_OUTPUT_TOKENS ??= '512';
  process.env.AI_MAX_RETRIES = '0';
}

const app = createApp();
const agent = request.agent(app);
const email = `ollama-live-${Date.now()}@proofpath.invalid`;
const password = 'Local-Ollama-Test-Password-77';
let userId = '';
let csrf = '';

async function csrfToken() {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return response.body.csrfToken as string;
}

describe.skipIf(!liveEnabled)('authenticated local Ollama Copilot integration', () => {
  beforeAll(async () => {
    csrf = await csrfToken();
    const created = await agent.post('/api/auth/register').set('x-csrf-token', csrf).send({ email, password, termsAccepted: true });
    expect(created.status).toBe(201);
    userId = created.body.user.id as string;
    csrf = await csrfToken();
  });

  afterAll(async () => {
    if (userId) await pool.query('DELETE FROM users WHERE id=$1', [userId]);
    await closeDatabase();
  });

  it('uses published-only RAG, enforces student auth/CSRF, and records local usage without external cost', async () => {
    expect((await request(app).get('/api/copilot/status')).status).toBe(401);
    expect((await agent.get('/api/copilot/status')).body.ai).toMatchObject({ provider: 'ollama', model, liveInvocation: true });
    expect((await agent.get('/api/admin/copilot/usage')).status).toBe(403);

    const conversation = await agent.post('/api/copilot/conversations').set('x-csrf-token', csrf).send({});
    expect(conversation.status).toBe(201);
    const id = conversation.body.conversation.id as string;
    const question = 'What verified admission requirements are available for published universities in the catalogue?';
    expect((await agent.post(`/api/copilot/conversations/${id}/messages/structured`).send({ content: question })).status).toBe(403);

    const answer = await agent.post(`/api/copilot/conversations/${id}/messages/structured`).set('x-csrf-token', csrf).send({ content: question });
    expect(answer.status, JSON.stringify(answer.body)).toBe(201);
    expect(answer.body.citations).toEqual([]);
    expect(answer.body.confidence).toBe('unknown');
    expect(answer.body.message.content).toMatch(/catalogue|available|published|source|information/i);

    const usage = await pool.query('SELECT provider,model,status,input_tokens,output_tokens,estimated_cost_usd FROM ai_usage_events WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [userId]);
    expect(usage.rows[0]).toMatchObject({ provider: 'ollama', model, status: 'completed', estimated_cost_usd: null });
    expect(Number(usage.rows[0].input_tokens)).toBeGreaterThan(0);
    expect(Number(usage.rows[0].output_tokens)).toBeGreaterThan(0);

    const stored = await agent.get(`/api/copilot/conversations/${id}`);
    expect(stored.status).toBe(200);
    expect(stored.body.messages.at(-1).citations).toEqual([]);
  }, 120_000);
});
