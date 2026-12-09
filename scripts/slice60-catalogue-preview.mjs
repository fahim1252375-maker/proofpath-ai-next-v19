import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const root = resolve(new URL('../catalogue/research/global/execution-slice-6.0-global-catalogue-20261207/', import.meta.url).pathname);
const data = JSON.parse(await readFile(resolve(root, 'catalogue_research.json'), 'utf8'));
const historical = JSON.parse(await readFile(resolve(root, 'historical_identity_keys.json'), 'utf8'));
const normalize = value => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const key = row => `${row.record_type}:${normalize(row.title || row.official_name)}:${row.country_code}`;
const seen = new Map();
const rows = data.map(row => {
  const identity = key(row);
  const prior = seen.get(identity);
  seen.set(identity, row.external_key);
  const duplicateOf = historical[identity] ?? (prior ? prior : null);
  const missing = [];
  if (!row.source_url || !row.source_title || !row.publisher) missing.push('source identity');
  if (!row.snapshot_sha256) missing.push('source snapshot hash');
  if (!row.bangladesh_eligibility) missing.push('Bangladesh assessment');
  return { external_key: row.external_key, record_type: row.record_type, identity, status: duplicateOf ? 'duplicate' : (missing.length ? 'review_required' : 'valid'), duplicate_of: duplicateOf, missing };
});
const preview = { generated_at: '2026-12-07', mode: 'offline_dry_run', database_written: false, total_rows: rows.length, counts: Object.fromEntries(Object.entries(Object.groupBy(rows, row => row.status)).map(([status, values]) => [status, values.length])), rows, policy: 'No automatic import or publication. Missing snapshot hashes and unresolved conflicts keep every row out of IMPORT_READY.' };
const manifest = [];
for (const file of ['catalogue_research.json', 'catalogue_research.csv', 'pilot_eligibility.csv', 'evidence_manifest.csv', 'duplicate_conflict_report.csv', 'historical_identity_keys.json']) {
  const content = await readFile(resolve(root, file));
  manifest.push({ file, sha256: createHash('sha256').update(content).digest('hex'), bytes: content.length });
}
await writeFile(resolve(root, 'import_preview.json'), JSON.stringify(preview, null, 2) + '\n');
await writeFile(resolve(root, 'evidence_manifest.json'), JSON.stringify({ generated_at: '2026-12-07', snapshot_policy: 'snapshot_sha256 is blank until repository-approved source capture', files: manifest }, null, 2) + '\n');
await mkdir(dirname(resolve(root, 'preview_run.txt')), { recursive: true });
await writeFile(resolve(root, 'preview_run.txt'), `node scripts/slice60-catalogue-preview.mjs\nmode=offline_dry_run\ndatabase_written=false\nrows=${rows.length}\n`);
console.log(JSON.stringify(preview, null, 2));
