import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { lstat, readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { dirname, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';

export const localBackupDirectory = resolve(tmpdir(), 'proofpath-local-backups');
export const execFileAsync = promisify(execFile);

export function requireLoopbackDatabase(allowedNames) {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error('DATABASE_URL is required.');
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  if (!['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host)) {
    throw new Error('Refusing local database operation: DATABASE_URL must use loopback.');
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!allowedNames.includes(database)) {
    throw new Error(`Refusing local database operation for database ${database}.`);
  }
  if (!url.username || url.password || url.search || url.hash) {
    throw new Error('Use a local trust-auth DATABASE_URL without passwords, query parameters or fragments.');
  }
  return {
    url,
    host: host.replace(/^\[|\]$/g, ''),
    port: url.port || '5432',
    username: decodeURIComponent(url.username),
    database,
  };
}

export function requireLocalBackupFile(raw) {
  if (!raw) throw new Error(`Pass a backup file from ${localBackupDirectory}.`);
  const file = resolve(raw);
  if (!file.startsWith(`${localBackupDirectory}${sep}`)) {
    throw new Error(`Refusing to read outside ${localBackupDirectory}.`);
  }
  return file;
}

export async function verifyLocalBackup(file) {
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink()) throw new Error('Backup must be a regular local file.');
  const checksumText = await readFile(`${file}.sha256`, 'utf8');
  const expected = checksumText.trim().split(/\s+/)[0]?.toLowerCase();
  const bytes = await readFile(file);
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (!expected || !/^[a-f0-9]{64}$/.test(expected) || expected !== actual) {
    throw new Error('Backup SHA-256 verification failed.');
  }
  await execFileAsync('pg_restore', ['--list', file], { maxBuffer: 4 * 1024 * 1024 });
  return { file, sha256: actual, bytes: info.size };
}
