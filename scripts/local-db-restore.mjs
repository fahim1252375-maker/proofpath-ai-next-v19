import { Pool } from 'pg';
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileAsync, requireLocalBackupFile, requireLoopbackDatabase, verifyLocalBackup } from './local-db-backup-lib.mjs';

const database = requireLoopbackDatabase(['proofpath_restore_test']);
const file = requireLocalBackupFile(process.argv[2]);
const backup = await verifyLocalBackup(file);
await execFileAsync('pg_restore', [
  '--exit-on-error', '--single-transaction', '--no-owner', '--no-privileges',
  '--host', database.host, '--port', database.port, '--username', database.username, '--dbname', database.database, file,
], { maxBuffer: 4 * 1024 * 1024, env: { ...process.env, PGPASSWORD: '' } });
const pool = new Pool({ connectionString: database.url.toString(), max: 1 });
try {
  const expectedMigrations = (await readdir(fileURLToPath(new URL('../server/db/migrations/', import.meta.url))))
    .filter(name => name.endsWith('.sql'))
    .sort();
  const result = await pool.query('SELECT name FROM schema_migrations ORDER BY name');
  const restoredMigrations = result.rows.map(row => String(row.name));
  const migrationCount = restoredMigrations.length;
  if (JSON.stringify(restoredMigrations) !== JSON.stringify(expectedMigrations)) {
    throw new Error(`Restored migration ledger does not match the ${expectedMigrations.length} migrations in this source tree.`);
  }
  console.log(JSON.stringify({ database: database.database, sha256: backup.sha256, migrationCount, restored: true }, null, 2));
} finally {
  await pool.end();
}
