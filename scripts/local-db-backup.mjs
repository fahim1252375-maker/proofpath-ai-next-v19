import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { localBackupDirectory, execFileAsync, requireLoopbackDatabase } from './local-db-backup-lib.mjs';

const database = requireLoopbackDatabase(['proofpath_test', 'proofpath_upgrade66']);
await mkdir(localBackupDirectory, { recursive: true, mode: 0o700 });
const stamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
const file = join(localBackupDirectory, `${database.database}-${stamp}.dump`);
await execFileAsync('pg_dump', [
  '--format=custom', '--no-owner', '--no-privileges', '--file', file,
  '--host', database.host, '--port', database.port, '--username', database.username, '--dbname', database.database,
], { maxBuffer: 4 * 1024 * 1024, env: { ...process.env, PGPASSWORD: '' } });
const bytes = await (await import('node:fs/promises')).readFile(file);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const { writeFile } = await import('node:fs/promises');
await writeFile(`${file}.sha256`, `${sha256}  ${file.split('/').at(-1)}\n`, { mode: 0o600 });
console.log(JSON.stringify({ database: database.database, file, bytes: bytes.length, sha256, destination: 'temporary local directory' }, null, 2));
