import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDatabase, pool } from '../db/index.js';
import { releaseCloudflareNeurons, reserveCloudflareNeurons, settleCloudflareNeurons } from '../src/modules/copilot/neuron-quota.js';
import { CLOUDFLARE_FREE_MODEL } from '../src/modules/copilot/neuron-quota-policy.js';

let disposableLocalDatabase = false;

function assertDisposableLocalDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('This integration test requires DATABASE_URL for a disposable local PostgreSQL database.');
  const hostname = new URL(connectionString).hostname;
  if (!['127.0.0.1', 'localhost', '::1'].includes(hostname)) {
    throw new Error('This integration test may only modify a disposable local PostgreSQL database.');
  }
}

async function clearToday() {
  await pool.query("DELETE FROM ai_daily_neuron_usage WHERE quota_date=(now() AT TIME ZONE 'UTC')::date");
}

beforeAll(async () => {
  assertDisposableLocalDatabase();
  disposableLocalDatabase = true;
  await clearToday();
});

afterAll(async () => {
  try {
    if (disposableLocalDatabase) await clearToday();
  } finally {
    await closeDatabase();
  }
});

describe('Cloudflare daily neuron quota persistence', () => {
  it('settles known usage and retains an unknown bill as a reservation until reset', async () => {
    const messages = [{ role: 'user' as const, content: 'Synthetic quota integration check.' }];
    const known = await reserveCloudflareNeurons(messages, 800, CLOUDFLARE_FREE_MODEL);
    let rows = await pool.query("SELECT reserved_neurons::text,used_neurons::text FROM ai_daily_neuron_usage WHERE quota_date=(now() AT TIME ZONE 'UTC')::date");
    expect(Number(rows.rows[0].reserved_neurons)).toBe(known.neurons);

    await settleCloudflareNeurons(known, 1.25);
    rows = await pool.query("SELECT reserved_neurons::text,used_neurons::text FROM ai_daily_neuron_usage WHERE quota_date=(now() AT TIME ZONE 'UTC')::date");
    expect(Number(rows.rows[0].reserved_neurons)).toBe(0);
    expect(Number(rows.rows[0].used_neurons)).toBe(1.25);

    const unknown = await reserveCloudflareNeurons(messages, 800, CLOUDFLARE_FREE_MODEL);
    await settleCloudflareNeurons(unknown, null);
    rows = await pool.query("SELECT reserved_neurons::text,used_neurons::text FROM ai_daily_neuron_usage WHERE quota_date=(now() AT TIME ZONE 'UTC')::date");
    expect(Number(rows.rows[0].reserved_neurons)).toBe(unknown.neurons);
    expect(Number(rows.rows[0].used_neurons)).toBe(1.25);

    await releaseCloudflareNeurons(unknown);
    rows = await pool.query("SELECT reserved_neurons::text FROM ai_daily_neuron_usage WHERE quota_date=(now() AT TIME ZONE 'UTC')::date");
    expect(Number(rows.rows[0].reserved_neurons)).toBe(0);
  });

  it('atomically rejects reservations that would exceed the daily cap', async () => {
    await pool.query("INSERT INTO ai_daily_neuron_usage(quota_date,reserved_neurons,used_neurons) VALUES((now() AT TIME ZONE 'UTC')::date,0,9999.99) ON CONFLICT(quota_date) DO UPDATE SET reserved_neurons=0,used_neurons=9999.99");
    await expect(reserveCloudflareNeurons([{ role: 'user', content: 'Another synthetic request.' }], 800, CLOUDFLARE_FREE_MODEL)).rejects.toMatchObject({ code: 'AI_DAILY_QUOTA_EXHAUSTED', status: 429 });
    const rows = await pool.query("SELECT reserved_neurons::text,used_neurons::text FROM ai_daily_neuron_usage WHERE quota_date=(now() AT TIME ZONE 'UTC')::date");
    expect(Number(rows.rows[0].reserved_neurons)).toBe(0);
    expect(Number(rows.rows[0].used_neurons)).toBe(9999.99);
  });
});
