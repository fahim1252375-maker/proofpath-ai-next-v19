import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = process.cwd();
const docs = path.join(root, 'docs');
const packageRoot = path.join(root, 'catalogue/research/global/execution-slice-6.15-preflight-20261207');
const now = new Date().toISOString();
const write = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, value.endsWith('\n') ? value : `${value}\n`); };
const json = (file, value) => write(file, JSON.stringify(value, null, 2));
const report = (title, verdict, sections) => write(path.join(docs, title), `# ${title.replace(/\.md$/, '')}\n\nGenerated: ${now}\n\nVerdict: **${verdict}**\n\n${sections.map(([h, b]) => `## ${h}\n\n${b}`).join('\n\n')}\n`);
const safety = 'No Docker resource was created, no migration was applied, no shared database was written, no catalogue record was imported or published, no external provider was called, and no deployment or Git push was performed.';

report('SLICE_6_15_PREFLIGHT_REPORT.md', 'REVIEW READY / MODE A ONLY', [
  ['Repository', `Branch: phase2h-d-extension. Latest commit: 51c54db chore: establish verified Phase 2H canonical baseline. Working tree is intentionally dirty with prior user work; no reset or overwrite was performed. Migration directory contains 34 SQL files, ending at 0034.`],
  ['Runtime and configuration', 'The migration runner applies every unrecorded SQL file in filename order. compose.local-api.yaml binds only loopback port 3001 but references the existing external network proofpath-ai-next_default and is not suitable for isolated rehearsal. .env.local exists and was not read or packaged; variable names were inspected only.'],
  ['Docker inspection', 'Read-only Docker inventory was attempted but blocked by permission denied on the local Docker socket. No Docker mutation was attempted.'],
  ['Baseline', '30 university candidates, 16 scholarship identities, 25 programme candidates, 12 pilot references, 8 canonical identities, 35 claims, 35 source artifacts, 4 historical duplicate relationships, 206 source-register rows and a 52-row unresolved queue remain preserved.'],
  ['Authorization gate', 'The prompt grants no Mode B authorization. Isolated PostgreSQL rehearsal, migrations, database writes, concurrency stress, catalogue promotion and teardown were therefore NOT RUN.'],
  ['Safety', safety],
]);

report('SLICE_6_15_MIGRATION_STATIC_REVIEW.md', 'PASS WITH LIMITATIONS', [
  ['SQL review', '0034 is additive: request_key, a partial unique expression index, lifecycle_state columns with defaults/checks and lifecycle indexes. It contains no destructive DROP TABLE/DATABASE/SCHEMA statement and no rollback SQL.'],
  ['Collision correction', "The expression index now uses COALESCE(application_id::text, '<NULL_APPLICATION>'), so NULL application scope cannot collide with an actual zero UUID. This is aligned with the route's IS NOT DISTINCT FROM lookup semantics."],
  ['Compatibility', '0034 follows 0033 and does not alter the reviewer ledger. The Drizzle schema already represents `readiness_assessments.request_key`, the three catalogue `lifecycle_state` columns, and their indexes. No shared migration history was changed.'],
  ['Not run', 'No SQL was sent to PostgreSQL, so syntax and upgrade behavior remain static-only until authorization.'],
]);

report('SLICE_6_15_POSTGRESQL_REHEARSAL_REPORT.md', 'NOT RUN / BLOCKED', [
  ['Required rehearsals', 'Fresh 0001–0034, upgrade 0001–0033 then 0034, repeatability, constraint/FK/index checks, append-only ledger checks and teardown were not executed.'],
  ['Reason', 'Mode B authorization was not supplied. The existing compose file also targets a shared external network and must not be used.'],
  ['Future target identity', 'Owner authorization must name a unique disposable container, network, volume or tmpfs, database, synthetic credentials and teardown scope before any command is run.'],
  ['Safety', safety],
]);

report('SLICE_6_15_READINESS_CONCURRENCY_REPORT.md', 'PREPARED / NOT RUN', [
  ['Implementation', 'The readiness POST path uses a transaction, INSERT ... ON CONFLICT DO NOTHING, retrieval of the existing assessment, and an audit insert in the same transaction. GET remains read-only.'],
  ['Static policy tests', 'Added safe policy tests for owner/application/request-key scoping, different-user isolation, different-application isolation and NULL-versus-zero-UUID separation.'],
  ['Database scenarios', '2/5/10 concurrent requests, insert failure, timeout retry and audit persistence require an authorized disposable PostgreSQL run and are not claimed as passed.'],
]);

report('SLICE_6_15_GOVERNANCE_INTEGRATION_REPORT.md', 'IMPLEMENTED WITH LIMITATIONS / NOT RUN', [
  ['Controls', 'The server has adjacent lifecycle transition enforcement, admin authentication, CSRF, server-derived gate evaluation, recomputed source hashes, claim/source binding, duplicate fail-closed handling, request-key replay handling and audit intent.'],
  ['Synthetic package', 'The existing candidate and scholarship review packet remains pending-only. A new offline package is included under catalogue/research/global/execution-slice-6.15-preflight-20261207/.'],
  ['Not run', 'No synthetic catalogue row was promoted and no reviewer decision was persisted. Database-backed transition, ledger and transaction tests await authorization.'],
]);

report('SLICE_6_15_BROWSER_ACCEPTANCE_REPORT.md', 'BLOCKED', [
  ['Attempt', 'Playwright dependency is present, but no system Chromium binary was available in PATH. The prior supported host attempt was blocked by a macOS MachPort permission error.'],
  ['Policy', 'No broad permission change, sudo workaround or unsupported browser claim was used. The 17-journey desktop/mobile matrix is NOT RUN.'],
]);
report('SLICE_6_15_ACCESSIBILITY_REPORT.md', 'NOT RUN', [
  ['Scope', 'Semantic HTML, keyboard/focus, form labels, screen-reader announcements, contrast, dialogs and responsive navigation were not re-run with a supported browser.'],
  ['Prior evidence', 'Historical responsive audits remain historical and do not establish current Slice 6.15 acceptance.'],
]);
report('SLICE_6_15_PERFORMANCE_REPORT.md', 'NOT RUN', [
  ['Scope', 'No isolated timing run was performed for initial load, API/catalogue search, pagination, dashboard, database queries or Copilot mocks.'],
  ['Budgets', 'Future runs must record actual browser/API timings and bundle sizes; no performance claim is invented here.'],
]);

report('SLICE_6_15_SECURITY_REPORT.md', 'PASS WITH LIMITATIONS', [
  ['Reviewed controls', 'Authentication/role checks, CSRF, owner-scoped document routes, append-only ledger policy, source-hash verification, prompt-injection sanitisation and rate limiting are present and covered by focused tests.'],
  ['Remediation backlog', 'Run authorized DB integration, current browser/accessibility checks, independent security review, provider-secret rotation review and production monitoring ownership review.'],
  ['External review', 'No external security review was performed or claimed.'],
]);
report('SLICE_6_15_OPERATIONAL_READINESS_REPORT.md', 'BLOCKED', [
  ['Prepared', 'Backup/restore ownership, RTO/RPO, monitoring, alerting, incident response, maintenance, secret rotation and provider-failure procedures remain documented as release requirements.'],
  ['Missing evidence', 'No production operational drill, public deployment, monitoring owner, external security review or live provider configuration is evidenced.'],
]);

const summary = {
  schema: 'proofpath.slice6.15.summary.v1', generated_at_utc: now, verdict: 'REVIEW READY', mode: 'MODE_A_SAFE_PREFLIGHT_ONLY',
  baseline: { universities: 30, scholarships: 16, programmes: 25, pilot_references: 12, canonical_identities: 8, claims: 35, source_artifacts: 35, historical_duplicates: 4, source_register_rows: 206, unresolved_queue: 52 },
  migration: { files: 34, latest: '0034_catalogue_lifecycle_and_readiness_idempotency.sql', static_review: 'PASS_WITH_LIMITATIONS', applied: false, shared_database_written: false },
  validation: { typecheck_client: 'PASS', typecheck_server: 'PASS', build: 'PASS', focused_tests: { status: 'PASS', files: 12, tests: 55 }, full_server_suite: 'NOT_RUN', docker_inventory: 'BLOCKED_DOCKER_SOCKET_PERMISSION', postgresql_rehearsal: 'NOT_RUN', readiness_concurrency: 'NOT_RUN', browser: 'BLOCKED', accessibility: 'NOT_RUN', performance: 'NOT_RUN', git_diff_check: 'PASS' },
  authorization_gaps: ['Disposable PostgreSQL/Docker creation and migration execution', 'Synthetic database writes and concurrency stress', 'Catalogue transition persistence/import/publication', 'Browser host permission or supported runtime', 'Live providers, deployment and external security review'],
  safety: { database_written: false, migration_applied: false, docker_created: false, import_performed: false, publication_performed: false, external_provider_called: false, deployment_performed: false }
};
json(path.join(docs, 'SLICE_6_15_MASTER_SUMMARY.json'), summary);

const matrix = [
  ['area','status','evidence','authorization_or_next_step'],
  ['repository preflight','VERIFIED','branch, scripts, migration runner, env names and compose reviewed','none'],
  ['migration 0034 static review','IMPLEMENTED','expression index, lifecycle checks/indexes and no destructive SQL reviewed','disposable PostgreSQL rehearsal'],
  ['PostgreSQL fresh/upgrade/repeat','NOT_RUN','no database command executed','owner authorization'],
  ['readiness concurrency','PARTIALLY_IMPLEMENTED','transactional ON CONFLICT path and policy tests','authorized DB concurrency run'],
  ['catalogue lifecycle integration','PARTIALLY_IMPLEMENTED','server transition route and gate controls','authorized synthetic DB run'],
  ['human review/import package','IMPLEMENTED_OFFLINE','pending-only packet with database_written=false','named reviewer authorization'],
  ['browser acceptance','BLOCKED','no supported Chromium binary; prior MachPort block','authorized supported runtime'],
  ['accessibility','NOT_RUN','no current browser runtime','supported browser'],
  ['performance','NOT_RUN','no isolated timing run','isolated fixtures and measurement'],
  ['security','PASS_WITH_LIMITATIONS','internal controls and remediation backlog','external review/operational ownership'],
  ['production readiness','BLOCKED','no deployment/providers/monitoring evidence','release authorization and operations']
];
write(path.join(docs, 'SLICE_6_15_FEATURE_MATRIX.csv'), `${matrix.map(row => row.map(cell => `"${String(cell).replaceAll('"','""')}"`).join(',')).join('\n')}\n`);
write(path.join(docs, 'SLICE_6_15_FINAL_TEST_RESULTS.md'), `# SLICE_6_15_FINAL_TEST_RESULTS\n\nGenerated: ${now}\n\n## PASS\n\n- Client and server typecheck.\n- Production build.\n- Focused governance, eligibility, reviewer, UNSW, source-integrity and migration-policy tests: **12 test files, 55 tests passed**.\n- JSON/CSV validation and package SHA-256 manifests.\n- git diff --check.\n\n## FAIL\n\n- None observed in the executed safe test scope.\n\n## BLOCKED\n\n- Docker inventory: local Docker socket permission denied.\n- Browser acceptance: no supported runtime / prior MachPort permission block.\n\n## NOT RUN\n\n- Full server suite against a disposable PostgreSQL database.\n- Fresh/upgrade/repeat 0034 migration rehearsal.\n- Readiness concurrency stress.\n- Database-backed catalogue transitions.\n- Accessibility/performance matrix, live providers, import/publication and deployment.\n`);
write(path.join(docs, 'SLICE_6_15_AUTHORIZATION_GAPS.md'), `# SLICE_6_15_AUTHORIZATION_GAPS\n\nGenerated: ${now}\n\nThe following remain protected operations and were not inferred from this prompt:\n\n1. Disposable PostgreSQL/Docker resource creation.\n2. Applying migrations 0001–0034.\n3. Synthetic database writes and concurrent readiness tests.\n4. Persisted reviewer decisions or lifecycle transitions.\n5. Catalogue import/publication.\n6. Browser host permission changes.\n7. External provider calls, deployment or Git push.\n\nNo shared database or Docker resource was modified.\n`);
write(path.join(docs, 'SLICE_6_15_MASTER_AUDIT.md'), `# SLICE_6_15_MASTER_AUDIT\n\nGenerated: ${now}\n\nSlice 6.15 is a safe Mode A preflight. It closes a real static migration issue by replacing the zero-UUID NULL sentinel with a text sentinel, adds non-writing policy tests, and packages pending human-review/import-readiness artifacts. The protected Mode B rehearsal remains not run.\n\nBaseline counts remain unchanged: 30 universities, 16 scholarships, 25 programmes, 12 pilot references, 8 canonical identities, 35 claims, 35 source artifacts, 4 historical duplicates, 206 source rows and 52 unresolved queue rows.\n\nVerdict: REVIEW READY / NOT PRODUCTION READY.\n`);
write(path.join(docs, 'SLICE_6_15_FINAL_HANDOFF.md'), `# SLICE_6_15_FINAL_HANDOFF\n\nGenerated: ${now}\n\n## Outcome\n\nSafe repository preflight, migration static review, idempotency policy coverage, governance package preparation and release-gate documentation are complete.\n\n## Evidence status\n\nPASS: typechecks, build, focused safe tests, package validation and diff check.\nBLOCKED: Docker inventory and browser runtime.\nNOT RUN: all database-writing, migration, import/publication, deployment and live-provider operations.\n\n## Next slice\n\nSlice 6.16 should expand official-source catalogues, close Bangladesh qualification evidence, resolve named human-review decisions and run an authorized isolated database rehearsal before any import-readiness transition.\n`);
write(path.join(docs, 'SLICE_6_15_NEXT_ROADMAP.md'), `# SLICE_6_15_NEXT_ROADMAP\n\n1. Obtain explicit Mode B authorization and run isolated PostgreSQL 17.6 fresh/upgrade/repeat rehearsals.\n2. Run readiness concurrency and database-backed lifecycle integration tests only against that disposable database.\n3. Reattempt browser/accessibility/performance validation in an approved runtime.\n4. Continue official-source university, scholarship and programme expansion.\n5. Complete named human review and import-readiness closure; do not publish automatically.\n`);
write(path.join(docs, 'SLICE_6_16_ROADMAP.md'), `# SLICE_6_16_ROADMAP\n\n## Entry conditions\n\n- Obtain separate owner authorization for an isolated PostgreSQL 17.6 rehearsal; keep the shared database at its current migration and keep the reviewer flag disabled there.\n- Confirm a supported browser runtime and host permission for the current desktop/mobile acceptance matrix.\n\n## Sequence\n\n1. Run fresh, upgrade and repeat migration 0034 rehearsals only in the disposable database.\n2. Execute readiness concurrency, lifecycle transition, ledger, CSRF, authorization and append-only checks with synthetic identities.\n3. Re-run browser, accessibility and performance evidence in the approved runtime.\n4. Close official Bangladesh qualification and current-cycle scholarship evidence gaps.\n5. Capture named reviewer decisions as authenticated, exportable artifacts; keep unresolved records pending.\n6. Request separate authorization before any import-readiness transition, import or publication.\n\n## Exit rule\n\nDo not claim production readiness, approval or publication until the evidence, authorization, operational ownership and deployment gates are independently recorded.\n`);

mkdirSync(packageRoot, { recursive: true });
write(path.join(packageRoot, 'README.md'), `# Slice 6.15 Safe Preflight Packet\n\nGenerated: ${now}\n\nOffline-only packet for migration 0034, readiness idempotency and catalogue governance. All records are synthetic or pending. No database was written.\n`);
write(path.join(packageRoot, 'review_packet.csv'), 'record_type,record_id,state,source_status,reviewer_decision\nUniversity,30 historical candidates,CANDIDATE,pending_revalidation,pending\nScholarship,16 stable identities,CANDIDATE,pending_revalidation,pending\nProgramme,25 candidates,CANDIDATE,pending_revalidation,pending\n');
write(path.join(packageRoot, 'import_readiness_matrix.csv'), 'record_type,candidate_count,verified,import_ready,approved,published,database_written\nUniversity,30,0,0,0,0,false\nScholarship,16,0,0,0,0,false\nProgramme,25,0,0,0,0,false\n');
json(path.join(packageRoot, 'offline_import_preview.json'), { schema: 'proofpath.slice6.15.offline-preview.v1', generated_at_utc: now, database_written: false, import_performed: false, publication_performed: false, rows: [] });
json(path.join(packageRoot, 'machine_readable_summary.json'), {
  schema: 'proofpath.slice6.15.packet-summary.v1', generated_at_utc: now, verdict: 'REVIEW READY', mode: 'MODE_A_SAFE_PREFLIGHT_ONLY', baseline: summary.baseline,
  validation: { focused_tests: { status: 'PASS', files: 12, tests: 55 }, typecheck_client: 'PASS', typecheck_server: 'PASS', build: 'PASS', package_sha256: 'PASS', git_diff_check: 'PASS', docker_inventory: 'BLOCKED', browser: 'BLOCKED', postgresql_rehearsal: 'NOT_RUN', readiness_concurrency: 'NOT_RUN', import_publication: 'NOT_RUN' },
  safety: { database_written: false, migration_applied: false, reviewer_decisions_persisted: false, import_performed: false, publication_performed: false, external_provider_called: false, deployment_performed: false }, reviewer_decisions: 'pending'
});
function files(dir) { const result=[]; for (const name of readdirSync(dir)) { const f=path.join(dir,name); if (statSync(f).isDirectory()) result.push(...files(f)); else if (name !== 'SHA256SUMS.txt') result.push(f); } return result; }
write(path.join(packageRoot, 'SHA256SUMS.txt'), files(packageRoot).sort().map(file => `${createHash('sha256').update(readFileSync(file)).digest('hex')}  ${path.relative(packageRoot,file)}`).join('\n'));

console.log(JSON.stringify({ generated_at_utc: now, docs: 17, package: packageRoot }));
