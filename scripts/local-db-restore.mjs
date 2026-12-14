import { Pool } from 'pg';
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
  const result = await pool.query('SELECT count(*)::integer AS count FROM schema_migrations');
  const migrationCount = Number(result.rows[0].count);
  if (migrationCount !== 67) throw new Error(`Expected 67 restored migration records; found ${migrationCount}.`);
  console.log(JSON.stringify({ database: database.database, sha256: backup.sha256, migrationCount, restored: true }, null, 2));
} finally {
  await pool.end();
}
