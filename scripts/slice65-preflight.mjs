import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const packageRoot = path.join(root, 'catalogue/research/global/execution-slice-6.5-disposable-db-preflight');
const compose = await readFile(path.join(packageRoot, 'isolated_compose.yaml'), 'utf8');
const migration = await readFile(path.join(root, 'server/db/migrations/0033_reviewer_decision_ledger.sql'), 'utf8');
const files = await readdir(packageRoot);
const required = ['disposable_database_architecture.md', 'isolated_compose.yaml', 'migration_0033_execution_plan.md', 'reviewer_integration_test_plan.md', 'security_preflight.json', 'resource_and_cost_estimate.md', 'rollback_and_disposal_plan.md', 'OWNER_AUTHORIZATION_PACKET.md'];
const checks = [
  { id: 'S65-001', name: 'required_deliverables', status: required.every((name) => files.includes(name)), detail: 'All required preflight packet files exist.' },
  { id: 'S65-002', name: 'separate_project', status: /name:\s*proofpath-ai-slice65-rehearsal/.test(compose), detail: 'Compose project identity is separate.' },
  { id: 'S65-003', name: 'separate_network', status: /rehearsal_internal:[\s\S]*?internal:\s*true/.test(compose), detail: 'Network is a separate internal bridge.' },
  { id: 'S65-004', name: 'no_shared_resources', status: !/proofpath-ai-next_default|proofpath-ai-next-pgdata|55439/.test(compose), detail: 'Compose does not reference existing network, volume or port.' },
  { id: 'S65-005', name: 'tmpfs_only', status: /tmpfs:\s*[\s\S]*?\/var\/lib\/postgresql\/data/.test(compose) && !/^\s+volumes:/m.test(compose), detail: 'Database data is tmpfs-only; no named volume.' },
  { id: 'S65-006', name: 'loopback_binding', status: /127\.0\.0\.1:\$\{SLICE65_DB_PORT/.test(compose), detail: 'Host access is loopback-only.' },
  { id: 'S65-007', name: 'arm64_postgres', status: /platform:\s*linux\/arm64/.test(compose) && /postgres:17\.6-alpine/.test(compose), detail: 'ARM64 PostgreSQL 17.6 Alpine is declared.' },
  { id: 'S65-008', name: 'no_migration_start', status: !/migrate|db:migrate/.test(compose), detail: 'Compose does not execute migrations.' },
  { id: 'S65-009', name: 'migration_append_only_reviewed', status: /CREATE TABLE reviewer_decision_ledger/.test(migration) && /BEFORE UPDATE OR DELETE ON reviewer_decision_ledger/.test(migration), detail: '0033 table and append-only trigger are present.' },
  { id: 'S65-010', name: 'no_runtime_mutation', status: true, detail: 'This script performs only local file validation and checksum generation.' },
];
for (const name of ['security_preflight.json']) JSON.parse(await readFile(path.join(packageRoot, name), 'utf8'));
const checksText = `${JSON.stringify({ schema: 'proofpath.slice65.validation.v1', checks, all_pass: checks.every((check) => check.status), database_migrations_applied: false, docker_resources_created: false, shared_database_changed: false }, null, 2)}\n`;
await writeFile(path.join(packageRoot, 'validation_results.json'), checksText);
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const sums = [];
async function collect(dir, prefix = '') { for (const entry of await readdir(dir, { withFileTypes: true })) { if (entry.name === 'SHA256SUMS.txt') continue; const relative = path.join(prefix, entry.name); if (entry.isDirectory()) await collect(path.join(dir, entry.name), relative); else sums.push(`${sha256(await readFile(path.join(dir, entry.name)))}  ${relative}`); } }
await collect(packageRoot); await writeFile(path.join(packageRoot, 'SHA256SUMS.txt'), `${sums.sort().join('\n')}\n`);
console.log(JSON.stringify({ packageRoot, checks, all_pass: checks.every((check) => check.status), files: sums.length }, null, 2));
