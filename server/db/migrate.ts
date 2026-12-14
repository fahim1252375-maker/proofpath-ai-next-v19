import 'dotenv/config';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { pool } from './index.js';

const defaultMigrationDirectory = join(dirname(fileURLToPath(import.meta.url)), 'migrations');
const lockKey = 7420182601;

/** Apply ordered SQL migrations, committing each ledger row with its SQL change. */
export async function runMigrations(migrationDirectory = defaultMigrationDirectory, database: Pool = pool): Promise<string[]> {
  const client = await database.connect();
  const applied: string[] = [];
  let locked = false;
  try {
    await client.query('SELECT pg_advisory_lock($1)', [lockKey]);
    locked = true;
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const files = (await readdir(migrationDirectory)).filter(file => file.endsWith('.sql')).sort();
    for (const name of files) {
      const found = await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name]);
      if (found.rowCount) continue;
      const sql = await readFile(join(migrationDirectory, name), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(name) VALUES($1)', [name]);
        await client.query('COMMIT');
        applied.push(name);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
    return applied;
  } finally {
    try {
      if (locked) await client.query('SELECT pg_advisory_unlock($1)', [lockKey]);
    } finally {
      client.release();
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const applied = await runMigrations();
    for (const name of applied) console.log(`Applied migration ${name}`);
  } finally {
    await pool.end();
  }
}
