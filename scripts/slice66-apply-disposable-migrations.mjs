import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const container = 'proofpath-ai-slice65-rehearsal-rehearsal-db-1';
const migrationDirectory = path.join(root, 'server/db/migrations');
const psqlArgs = ['exec', '-i', container, 'psql', '-U', 'proofpath_slice65', '-d', 'proofpath_slice65_rehearsal'];
const run = (args, input) => execFileSync('docker', args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
run([...psqlArgs, '-v', 'ON_ERROR_STOP=1', '-c', 'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())']);
const applied = new Set(run([...psqlArgs, '-Atc', 'SELECT name FROM schema_migrations ORDER BY name']).trim().split('\n').filter(Boolean));
const files = (await readdir(migrationDirectory)).filter((name) => name.endsWith('.sql')).sort();
const appliedNow = [];
for (const name of files) {
  if (applied.has(name)) continue;
  const migration = await readFile(path.join(migrationDirectory, name), 'utf8');
  const sql = `${migration}\nINSERT INTO schema_migrations(name) VALUES ('${name.replaceAll("'", "''")}') ON CONFLICT DO NOTHING;\n`;
  run([...psqlArgs, '-v', 'ON_ERROR_STOP=1', '-1', '-f', '-'], sql);
  appliedNow.push(name);
  console.log(`Applied ${name}`);
}
console.log(JSON.stringify({ container, applied: appliedNow.length, first: appliedNow[0], last: appliedNow.at(-1), total: files.length }));
