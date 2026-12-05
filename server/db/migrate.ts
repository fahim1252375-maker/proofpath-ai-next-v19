import 'dotenv/config';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './index.js';

const migrationDirectory = join(dirname(fileURLToPath(import.meta.url)), 'migrations');
const lockKey = 7420182601;
const client = await pool.connect();
try {
  await client.query('SELECT pg_advisory_lock($1)', [lockKey]);
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const files = (await readdir(migrationDirectory)).filter(f=>f.endsWith('.sql')).sort();
  for (const name of files) {
    const found = await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name]);
    if (found.rowCount) continue;
    const sql = await readFile(join(migrationDirectory,name),'utf8');
    try { await client.query('BEGIN'); await client.query(sql); await client.query('INSERT INTO schema_migrations(name) VALUES($1)',[name]); await client.query('COMMIT'); console.log(`Applied migration ${name}`); }
    catch (error) { await client.query('ROLLBACK'); throw error; }
  }
} finally {
  try { await client.query('SELECT pg_advisory_unlock($1)', [lockKey]); }
  finally { client.release(); await pool.end(); }
}
