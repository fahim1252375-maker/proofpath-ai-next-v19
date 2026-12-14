import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../server/db/index.js';
import { runMigrations } from '../server/db/migrate.js';

const url = new URL(process.env.DATABASE_URL ?? '');
assert.ok(['127.0.0.1', 'localhost', '::1'].includes(url.hostname), 'Refusing migrations: DATABASE_URL must point to a loopback host.');
assert.equal(url.pathname, '/proofpath_upgrade66', 'Refusing migrations: this rehearsal requires the disposable proofpath_upgrade66 database.');

const migrationDirectory = fileURLToPath(new URL('../server/db/migrations/', import.meta.url));
const files = (await readdir(migrationDirectory)).filter(file => file.endsWith('.sql')).sort();
assert.ok(files.length >= 2, 'Expected at least two migrations for an upgrade rehearsal.');
const prior = files.slice(0, -1);
const current = files.at(-1)!;
const temporaryDirectory = await mkdtemp(join(tmpdir(), 'proofpath-upgrade66-'));

try {
  await Promise.all(prior.map(file => copyFile(join(migrationDirectory, file), join(temporaryDirectory, file))));
  const initialApplied = await runMigrations(temporaryDirectory, pool);
  assert.equal(initialApplied.length, prior.length);
  assert.equal(Number((await pool.query('SELECT count(*)::integer AS count FROM schema_migrations')).rows[0].count), prior.length);

  const upgradeApplied = await runMigrations(undefined, pool);
  assert.deepEqual(upgradeApplied, [current]);
  const noOp = await runMigrations(undefined, pool);
  assert.deepEqual(noOp, []);
  const schemaCount = Number((await pool.query('SELECT count(*)::integer AS count FROM schema_migrations')).rows[0].count);
  assert.equal(schemaCount, files.length);
  const calendarTables = ['calendar_oauth_states', 'calendar_connections', 'calendar_task_event_links'];
  for (const table of calendarTables) assert.equal((await pool.query('SELECT to_regclass($1) AS name', [table])).rows[0].name, table);
  const storageChecks = await pool.query(
    "SELECT conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid IN ('student_documents'::regclass, 'student_document_versions'::regclass) AND conname IN ('student_documents_storage_provider_check', 'student_document_versions_storage_provider_check') ORDER BY conname",
  );
  assert.equal(storageChecks.rows.length, 2);
  assert.ok(storageChecks.rows.every(row => String(row.definition).includes('filesystem')));
  const deletionProviderColumn = await pool.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name='document_object_deletion_jobs' AND column_name='storage_provider'",
  );
  assert.equal(deletionProviderColumn.rows.length, 1);
  console.log(JSON.stringify({ isolatedDatabase: 'proofpath_upgrade66 on loopback', startingLedger: prior.length, upgradeApplied: current, repeatedRunApplied: 0, finalLedger: schemaCount, calendarTables, filesystemStorageChecks: storageChecks.rows.length, deletionProviderColumn: true }, null, 2));
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
  await pool.end();
}
