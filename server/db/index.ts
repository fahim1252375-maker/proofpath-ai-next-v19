import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10, idleTimeoutMillis: 30_000 });
pool.on('error', (error: Error & { code?: string }) => {
  // Idle clients can be closed during a database restart. pg-pool removes the
  // failed client; handling the event prevents Node's unhandled error path from
  // terminating the API process before the next request can reconnect.
  console.error('PostgreSQL idle client error:', error.code ?? error.name);
});
export const db = drizzle(pool, { schema });
export async function closeDatabase() { await pool.end(); }
