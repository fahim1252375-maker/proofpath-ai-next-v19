import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDatabase, pool } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

const runId = randomUUID().replaceAll('-', '');
const firstName = `9998_test_${runId}_first.sql`;
const failureName = `9999_test_${runId}_failure.sql`;
const firstTable = `test_migration_${runId}_first`;
const failureTable = `test_migration_${runId}_failure`;
let directory = '';

afterAll(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
  await closeDatabase();
});

describe('transactional migration runner recovery', () => {
  it('rolls back a failing migration, resumes it after correction, and then becomes a no-op', async () => {
    directory = await mkdtemp(join(tmpdir(), 'proofpath-migration-runner-'));
    await writeFile(join(directory, firstName), `CREATE TABLE ${firstTable} (id integer PRIMARY KEY);`);
    await writeFile(join(directory, failureName), `CREATE TABLE ${failureTable} (id integer PRIMARY KEY); SELECT 1 / 0;`);

    await expect(runMigrations(directory, pool)).rejects.toThrow();
    expect((await pool.query('SELECT to_regclass($1) AS name', [firstTable])).rows[0].name).toBe(firstTable);
    expect((await pool.query('SELECT to_regclass($1) AS name', [failureTable])).rows[0].name).toBeNull();
    expect((await pool.query('SELECT name FROM schema_migrations WHERE name=ANY($1::text[]) ORDER BY name', [[firstName, failureName]])).rows.map(row => row.name)).toEqual([firstName]);

    await writeFile(join(directory, failureName), `CREATE TABLE ${failureTable} (id integer PRIMARY KEY);`);
    await expect(runMigrations(directory, pool)).resolves.toEqual([failureName]);
    await expect(runMigrations(directory, pool)).resolves.toEqual([]);
    expect((await pool.query('SELECT to_regclass($1) AS name', [failureTable])).rows[0].name).toBe(failureTable);

    await pool.query('DROP TABLE IF EXISTS ' + firstTable + ', ' + failureTable);
    await pool.query('DELETE FROM schema_migrations WHERE name=ANY($1::text[])', [[firstName, failureName]]);
  });
});
