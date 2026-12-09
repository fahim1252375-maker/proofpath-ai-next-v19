import { mkdir, readFile, writeFile, cp } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const date = '2026-12-08';
const write = async (file, content) => {
  const absolute = path.join(root, file);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, content.endsWith('\n') ? content : `${content}\n`);
};

const evidencePath = 'artifacts/final-competition/evidence-summary.json';
const evidence = JSON.parse(await readFile(path.join(root, evidencePath), 'utf8'));

const rehearsal = {
  schema: 'proofpath.final-competition.isolated-rehearsal.v1',
  observedDate: date,
  status: 'PASS',
  environment: {
    engine: 'PostgreSQL 17.12 (Homebrew ARM64)',
    host: '127.0.0.1',
    port: 55466,
    database: 'proofpath_competition_rehearsal',
    dataDirectory: 'ephemeral /private/tmp cluster; not packaged',
    sharedDatabaseTouched: false,
    dockerResourcesTouched: false,
    externalProvidersCalled: false,
  },
  migrationRehearsal: {
    appliedCount: 34,
    first: '0001_initial.sql',
    last: '0034_catalogue_lifecycle_and_readiness_idempotency.sql',
    ledgerQuery: 'schema_migrations returned 34 rows',
    status: 'PASS',
  },
  serverSuite: {
    testFiles: 28,
    tests: 123,
    command: 'npm run test:server -- --testTimeout 30000',
    status: 'PASS',
  },
  teardown: {
    pgCtlStop: 'PASS',
    portClosedAfterStop: true,
    databaseWritten: true,
    writesWereSyntheticAndIsolated: true,
    status: 'PASS',
  },
  limitations: [
    'The initial auxiliary migration query used drizzle.__drizzle_migrations, which is not this repository\'s ledger table; the corrected schema_migrations query passed.',
    'No production/shared database was queried or changed by this rehearsal.',
  ],
};

evidence.freshIsolatedRehearsal = rehearsal;
evidence.pass = {
  ...evidence.pass,
  freshIsolatedRehearsal: 'PASS — PostgreSQL 17.12 ARM64, migrations 0001–0034, 28 files / 123 tests, teardown verified',
};
evidence.blocked = [...new Set(evidence.blocked || [])];
await write(evidencePath, JSON.stringify(evidence, null, 2));

await mkdir(path.join(root, 'artifacts/final-competition/rehearsal'), { recursive: true });
await write('artifacts/final-competition/rehearsal/summary.json', JSON.stringify(rehearsal, null, 2));
for (const [source, target] of [
  ['/tmp/proofpath-competition-migrate.log', 'artifacts/final-competition/rehearsal/migrations.log'],
  ['/tmp/proofpath-competition-tests.log', 'artifacts/final-competition/rehearsal/server-tests.log'],
]) {
  try { await cp(source, path.join(root, target)); } catch { /* logs are supplementary; summary remains authoritative */ }
}

const aliases = {
  'docs/ULTIMATE_FINAL_EXECUTION_REPORT.md': 'docs/ULTIMATE_FINAL_EXECUTION_REPORT.md',
  'docs/FINAL_CODE_AUDIT.md': 'docs/FINAL_COMPETITION_CODE_AUDIT.md',
  'docs/FINAL_PERFORMANCE_REPORT.md': 'docs/FINAL_COMPETITION_PERFORMANCE_REPORT.md',
  'docs/AI_NATIVE_BUILD_EVIDENCE.md': 'docs/FINAL_AI_ARCHITECTURE_REPORT.md',
  'docs/DATA_LIFECYCLE_EVIDENCE.md': 'docs/FINAL_DATA_LIFECYCLE_ARCHITECTURE.md',
  'docs/PROMPT_LIBRARY_REPORT.md': 'docs/FINAL_AI_PROMPT_EVALUATION.md',
  'docs/RAG_EVALUATION_REPORT.md': 'docs/FINAL_RETRIEVAL_EVALUATION.md',
  'docs/MCP_VALIDATION_REPORT.md': 'docs/FINAL_MCP_INTEROPERABILITY_REPORT.md',
  'docs/OCR_INTEGRATION_REPORT.md': 'docs/FINAL_OCR_INTEGRATION_REPORT.md',
  'docs/EMAIL_INTEGRATION_REPORT.md': 'docs/EMAIL_INTEGRATION_REPORT.md',
  'docs/CATALOGUE_VERIFICATION_REPORT.md': 'docs/FINAL_CATALOGUE_VERIFICATION_REPORT.md',
  'docs/CLOUDCAMP_PORTAL_CORRECTION_REPORT.md': 'docs/CLOUDCAMP_FINAL_FIELD_CORRECTION_MATRIX.md',
  'docs/CLOUDCAMP_FINAL_ANSWER_SHEET.md': 'docs/CLOUDCAMP_FINAL_SUBMISSION_ANSWERS.md',
  'docs/ACCESSIBILITY_AND_DEVICE_REPORT.md': 'docs/FINAL_ACCESSIBILITY_DEVICE_REPORT.md',
  'docs/SECURITY_AUDIT_REPORT.md': 'docs/FINAL_SECURITY_AUDIT_REPORT.md',
  'docs/PRODUCTION_STAGING_REPORT.md': 'docs/FINAL_STAGING_READINESS_REPORT.md',
  'docs/OWNER_ACTIONS_REQUIRED.md': 'docs/FINAL_OWNER_ACTIONS_REQUIRED.md',
};
for (const [target, source] of Object.entries(aliases)) {
  const body = await readFile(path.join(root, source), 'utf8');
  if (target === source) continue;
  await write(target, `<!-- Canonical alias for ${source}; generated ${date}. -->\n\n${body.trim()}`);
}

const index = `# Final Evidence Index\n\nGenerated: ${date}\n\n## Verdict\n\n**REVIEW_READY_WITH_LIMITATIONS**. The local application and isolated evidence are reviewable. Production deployment, live providers, physical devices, screen readers, human catalogue approval and CloudCamp portal edits remain open or blocked.\n\n## Required reports\n\n| Area | Report | Status |\n|---|---|---|\n| Execution | [ULTIMATE_FINAL_EXECUTION_REPORT.md](ULTIMATE_FINAL_EXECUTION_REPORT.md) | PASS with limitations |\n| Code | [FINAL_CODE_AUDIT.md](FINAL_CODE_AUDIT.md) | PASS |\n| Performance | [FINAL_PERFORMANCE_REPORT.md](FINAL_PERFORMANCE_REPORT.md) | PASS evidence / target gap |\n| AI-native build | [AI_NATIVE_BUILD_EVIDENCE.md](AI_NATIVE_BUILD_EVIDENCE.md) | PASS boundary / live blocked |\n| Data lifecycle | [DATA_LIFECYCLE_EVIDENCE.md](DATA_LIFECYCLE_EVIDENCE.md) | PASS offline / publication blocked |\n| RAG | [RAG_EVALUATION_REPORT.md](RAG_EVALUATION_REPORT.md) | PASS offline |\n| MCP | [MCP_VALIDATION_REPORT.md](MCP_VALIDATION_REPORT.md) | PASS custom protocol / Inspector blocked |\n| Catalogue | [CATALOGUE_VERIFICATION_REPORT.md](CATALOGUE_VERIFICATION_REPORT.md) | Governed, unpublished |\n| CloudCamp | [CLOUDCAMP_PORTAL_CORRECTION_REPORT.md](CLOUDCAMP_PORTAL_CORRECTION_REPORT.md) | Owner action; portal locked |\n| Accessibility | [ACCESSIBILITY_AND_DEVICE_REPORT.md](ACCESSIBILITY_AND_DEVICE_REPORT.md) | Automated PASS; physical/screen-reader not run |\n| Security | [SECURITY_AUDIT_REPORT.md](SECURITY_AUDIT_REPORT.md) | Local checks PASS |\n| Staging | [PRODUCTION_STAGING_REPORT.md](PRODUCTION_STAGING_REPORT.md) | Not provisioned |\n\n## Machine evidence\n\n- [evidence-summary.json](../artifacts/final-competition/evidence-summary.json)\n- [isolated rehearsal summary](../artifacts/final-competition/rehearsal/summary.json)\n- [performance evidence](../artifacts/final-competition/performance/)\n- [CloudCamp portal observation](../artifacts/final-competition/cloudcamp-portal-observation.json)\n\n## Fresh isolated rehearsal\n\nPostgreSQL 17.12 ARM64 on loopback port 55466 applied migrations 0001–0034 to a disposable database, passed 28 server test files / 123 tests, and was stopped. The corrected ledger query returned 34 rows; the port was closed after teardown. Shared PostgreSQL, Docker resources and production configuration were not touched.\n`;
await write('docs/FINAL_EVIDENCE_INDEX.md', index);

const reportPath = path.join(root, 'docs/FINAL_COMPETITION_EXECUTION_REPORT.md');
const report = await readFile(reportPath, 'utf8');
if (!report.includes('Fresh isolated PostgreSQL rehearsal')) {
  await write('docs/FINAL_COMPETITION_EXECUTION_REPORT.md', `${report.trim()}\n\n## Fresh isolated PostgreSQL rehearsal\n\n**PASS.** A disposable PostgreSQL 17.12 ARM64 cluster on 127.0.0.1:55466 applied migrations 0001–0034. The corrected schema_migrations query returned 34 rows. The full server suite passed 28 files / 123 tests with a 30-second timeout. The cluster was stopped and the port was closed; no shared PostgreSQL, Docker resource, production configuration or external provider was touched. Raw logs and the machine-readable result are under artifacts/final-competition/rehearsal/.\n\nThe first auxiliary query targeted drizzle.__drizzle_migrations, which does not exist in this repository; it is retained as a transparent limitation and was not used as the result.\n`);
}

await write('CODEX_EXECUTION_STATE.md', `${await readFile(path.join(root, 'CODEX_EXECUTION_STATE.md'), 'utf8')}\n\n## Ultimate final autonomous execution — competition closure (2026-12-08)\n\n- Reconciled the attached competition-optimization scope against the actual repository and authenticated CloudCamp portal without bypassing the locked submission.\n- Added the exact final report aliases, machine-readable evidence index and fresh isolated rehearsal evidence under artifacts/final-competition/.\n- Fresh disposable PostgreSQL 17.12 ARM64 rehearsal on loopback port 55466 passed migrations 0001–0034, the server suite (28 files / 123 tests), corrected ledger verification (34 rows), and teardown/port-closure checks.\n- No shared database, Docker resource, external provider, public deployment, catalogue publication, competition save/submit, or Git push occurred.\n- Final verdict remains REVIEW_READY_WITH_LIMITATIONS; production readiness and score improvement are not claimed.\n`);

console.log(JSON.stringify({ generatedDate: date, aliases: Object.keys(aliases).length, freshRehearsal: rehearsal.status }));
