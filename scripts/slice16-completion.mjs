import { mkdirSync, readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = process.cwd();
const docs = path.join(root, 'docs');
const packet = path.join(root, 'catalogue/research/global/execution-slice-6.16-completion-20261207');
const now = new Date().toISOString();
const summary = JSON.parse(readFileSync(path.join(docs, 'SLICE_6_15_MASTER_SUMMARY.json'), 'utf8'));
const b = summary.baseline;
const write = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, value.endsWith('\n') ? value : `${value}\n`); };
const json = (file, value) => write(file, JSON.stringify(value, null, 2));

const featureRows = [
  ['completion_dashboard', 'Project completion dashboard', 'IMPLEMENTED', 'Admin route and responsive status page backed by the verified Slice 6.15 summary.', 'Authenticated API session required for live inspection.'],
  ['catalogue_workspaces', 'University, programme and scholarship workspaces', 'PARTIALLY_IMPLEMENTED', 'Search, filters, detail pages, source trails and honest empty states are present.', 'Named human review and published records.'],
  ['reviewer_workbench', 'Human reviewer workbench', 'PARTIALLY_IMPLEMENTED', 'Evidence, hashes, Bangladesh notes, duplicate context and offline drafts are present.', 'Authenticated decisions and separately authorized persistence.'],
  ['lifecycle_gates', 'Catalogue lifecycle gates', 'PARTIALLY_IMPLEMENTED', 'Adjacent transition policy and server-derived gate evaluation are implemented.', 'Disposable migration 0034 rehearsal.'],
  ['student_journey', 'Student preparation journey', 'PARTIALLY_IMPLEMENTED', 'Profile, discovery, planning, documents, writing and readiness routes are connected.', 'Published catalogue records and current browser matrix.'],
  ['document_workspace', 'CV/SOP and private document workspace', 'VERIFIED', 'Prior synthetic export and ownership evidence is retained.', 'Cross-device browser validation remains separate.'],
  ['eligibility', 'Bangladesh eligibility explanations', 'PARTIALLY_IMPLEMENTED', 'Conservative, source-aware outcomes preserve unknown and review-required states.', 'Official-source gap closure per record.'],
  ['publication', 'Import, approval and publication', 'BLOCKED', 'No automatic approval or publication is performed.', 'Named reviewer decisions and owner authorization.'],
  ['live_providers', 'Email, OpenAI and OCR providers', 'NOT_CONFIGURED', 'No live provider calls or credentials were used.', 'Owner-approved credentials and provider smoke tests.'],
  ['deployment', 'Public deployment and operations', 'NOT_CONFIGURED', 'No public deployment, monitoring or external review is evidenced.', 'Separate deployment authorization.'],
];
const technicalRows = [
  ['client_typecheck', 'Client typecheck', 'VERIFIED', 'npm run typecheck passed.'],
  ['server_typecheck', 'Server typecheck', 'VERIFIED', 'npm run typecheck:server passed.'],
  ['production_build', 'Production build', 'VERIFIED', 'npm run build passed; existing large-chunk warning remains.'],
  ['focused_tests', 'Focused safe tests', 'VERIFIED', '8 files / 34 tests passed, including the new completion snapshot test.'],
  ['full_server_suite', 'Full server suite', 'NOT_TESTED', 'Not run against shared PostgreSQL or an authorized disposable database.'],
  ['browser', 'Browser validation', 'BLOCKED', 'Landing page loaded in the loopback in-app browser; authenticated app checks were blocked by absent API/session and exact viewport matrix was not run.'],
  ['api', 'API health/readiness', 'BLOCKED', '127.0.0.1:3001 was not listening during this slice.'],
  ['migration_0034', 'Migration 0034', 'PARTIALLY_IMPLEMENTED', 'Static review and idempotency policy exist; SQL was not applied.'],
];
const journeyRows = [
  ['registration', 'Registration and login', 'VERIFIED', 'Prior synthetic journey/authentication evidence.'],
  ['student_dashboard', 'Student dashboard', 'VERIFIED', 'Private dashboard and profile-readiness UI are implemented.'],
  ['discovery', 'University and scholarship discovery', 'PARTIALLY_IMPLEMENTED', 'Responsive search/detail surfaces and honest empty states.'],
  ['eligibility', 'Eligibility evaluation', 'PARTIALLY_IMPLEMENTED', 'Unknown/conditional outcomes fail closed.'],
  ['applications', 'Application preparation', 'PARTIALLY_IMPLEMENTED', 'Preparation tools exist; external submission is never automatic.'],
  ['documents', 'Document management', 'VERIFIED', 'Owner-scoped documents, consent and revocation paths.'],
  ['reviewer', 'Reviewer workbench', 'PARTIALLY_IMPLEMENTED', 'Offline evidence review is available; decisions remain pending.'],
];
const matrix = featureRows.map(([key, label, status, evidence, nextAction]) => ({ key, label, status, evidence, nextAction }));
const dashboard = {
  schema: 'proofpath.slice6.16.summary.v1', generated_at_utc: now, verdict: 'REVIEW READY', mode: 'LOCAL_IMPLEMENTATION_WITH_SAFE_VALIDATION',
  baseline: b, lifecycle: { candidate: 12, verified: 0, import_ready: 0, approved: 0, published: 0 },
  feature_status: matrix, technical_status: technicalRows.map(([key, label, status, evidence]) => ({ key, label, status, evidence })), journey_status: journeyRows.map(([key, label, status, evidence]) => ({ key, label, status, evidence })),
  tests: { client_typecheck: 'PASS', server_typecheck: 'PASS', production_build: 'PASS', focused_files: 8, focused_tests: 34, json_csv_validation: 'PASS', git_diff_check: 'PASS', full_server_suite: 'NOT_RUN' },
  preview: { url: 'http://127.0.0.1:5173/', landing_loaded: true, authenticated_dashboard: 'BLOCKED_API_UNAVAILABLE', exact_viewport_matrix: 'NOT_RUN' },
  safety: { shared_database_written: false, migration_0034_applied: false, reviewer_decisions_persisted: false, catalogue_imported: false, catalogue_published: false, external_provider_called: false, public_deployment_performed: false },
};

json(path.join(docs, 'SLICE_6_16_FEATURE_STATUS_MATRIX.json'), { schema: 'proofpath.slice6.16.feature-status.v1', generated_at_utc: now, rows: [...matrix, ...technicalRows.map(([key, label, status, evidence]) => ({ key, label, status, evidence, category: 'technical' })), ...journeyRows.map(([key, label, status, evidence]) => ({ key, label, status, evidence, category: 'student_journey' }))] });
write(path.join(docs, 'SLICE_6_16_FEATURE_STATUS_MATRIX.csv'), [['category', 'key', 'label', 'status', 'evidence', 'next_action'], ...featureRows.map(row => ['product', ...row]), ...technicalRows.map(row => ['technical', ...row, '']), ...journeyRows.map(row => ['student_journey', ...row, ''])].map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n'));
json(path.join(docs, 'SLICE_6_16_MASTER_SUMMARY.json'), dashboard);

write(path.join(docs, 'SLICE_6_16_COMPLETION_REPORT.md'), `# SLICE_6_16_COMPLETION_REPORT\n\nGenerated: ${now}\n\n## Verdict\n\n**REVIEW READY — NOT PRODUCTION READY**\n\nSlice 6.16 delivered a truthful admin-facing project completion dashboard, preserved the existing catalogue/reviewer architecture, added a responsive dashboard surface, and validated the safe local product path. No speculative catalogue records or lifecycle outcomes were created.\n\n## Baseline reconciliation\n\nThe latest verified repository snapshot records ${b.universities} university candidates, ${b.scholarships} scholarship identities, ${b.programmes} programme candidates, ${b.pilot_references} pilot references, ${b.canonical_identities} canonical identities, ${b.claims} provenance-linked claims, ${b.source_artifacts} source artifacts, ${b.historical_duplicates} historical duplicate relationships, ${b.source_register_rows} source-register rows and ${b.unresolved_queue} unresolved review-queue rows. These are distinct entity types and are not added together.\n\n## Implemented\n\n- Added /api/admin/completion, an authenticated, admin-only, read-only endpoint backed by docs/SLICE_6_15_MASTER_SUMMARY.json and provider configuration booleans only.\n- Added /app/admin/completion, with catalogue counts, separate lifecycle totals, product/technical/journey/provider status sections and explicit evidence/next-action text.\n- Added responsive dashboard styles for desktop, tablet and narrow screens.\n- Added a safe snapshot unit test and preserved the existing university, scholarship and reviewer workspaces.\n- Started the frontend on loopback at http://127.0.0.1:5173/; the landing page loaded in the supported in-app browser.\n\n## PASS\n\n- Client typecheck, server typecheck and production build.\n- Focused safe suite: 8 files / 34 tests.\n- Dashboard snapshot reconciliation: counts and zero publication outcomes match the verified summary.\n- JSON/CSV generation and source-preserving status matrix.\n- Loopback landing-page preview.\n\n## FAIL\n\n- None observed in the executed safe scope.\n\n## BLOCKED\n\n- Authenticated dashboard inspection: local API 127.0.0.1:3001 was unavailable.\n- Browser authenticated journey and exact 360/390/768/1024/1280/1440 matrix: API/session and viewport tooling were unavailable in this environment.\n- Database-backed reviewer/lifecycle validation: protected by migration and shared-database safety boundary.\n\n## NOT RUN\n\nFull server DB suite, migration 0034 execution, shared DB writes, reviewer decision persistence, catalogue import/publication, live providers, public deployment and external security review.\n`);
write(path.join(docs, 'SLICE_6_16_TEST_RESULTS.md'), `# SLICE_6_16_TEST_RESULTS\n\nGenerated: ${now}\n\n## PASS\n\n- npm run typecheck\n- npm run typecheck:server\n- npm run build\n- Focused server suite: 8 files, 34 tests passed\n- JSON/CSV validation\n- git diff --check\n\n## FAIL\n\n- None observed.\n\n## BLOCKED\n\n- Authenticated browser/API checks: local API was not listening on 127.0.0.1:3001.\n\n## NOT RUN\n\n- Full DB-backed suite\n- Shared PostgreSQL migration or writes\n- Exact responsive viewport matrix\n- Live provider calls, import, publication and deployment\n`);
write(path.join(docs, 'SLICE_6_16_RESPONSIVE_VALIDATION.md'), `# SLICE_6_16_RESPONSIVE_VALIDATION\n\nGenerated: ${now}\n\n## Implemented\n\nThe new completion dashboard uses responsive grids, stacked sections, mobile-safe status pills and narrow-screen padding. Existing workspace CSS already includes sidebar, table, modal and reviewer breakpoints.\n\n## Observed\n\nThe loopback landing page loaded successfully in the in-app browser at the local preview URL.\n\n## BLOCKED / NOT RUN\n\nThe authenticated workspace could not be reached because the local API/session service was unavailable. Exact visual runs at 360, 390, 768, 1024, 1280 and 1440 pixels were not claimed. No WCAG certification is claimed.\n`);
write(path.join(docs, 'SLICE_6_16_HUMAN_REVIEW_GUIDE.md'), `# SLICE_6_16_HUMAN_REVIEW_GUIDE\n\n1. Sign in with an authenticated administrator account.\n2. Open **Project completion** to understand the verified snapshot and blocked gates.\n3. Open **Reviewer workbench** and select a candidate from the queue.\n4. Inspect each claim, source URL, artifact path, retrieval time and SHA-256.\n5. Review Bangladesh qualification state, cycle/funding evidence, missing evidence and duplicate relationships.\n6. Capture an offline draft with the authenticated reviewer ID, exact reference, source ID, hash and rationale.\n7. Keep unresolved items pending; do not merge identities automatically.\n8. Request separate authorization before persistent decisions, lifecycle transitions, import or publication.\n\nTyped names are never treated as authenticated reviewer identities.\n`);
write(path.join(docs, 'SLICE_6_16_LIVE_PREVIEW_GUIDE.md'), `# SLICE_6_16_LIVE_PREVIEW_GUIDE\n\n## Current preview\n\nFrontend: http://127.0.0.1:5173/\n\nStarted with:\n\n\`\`\`sh\nnpm run dev -- --port 5173\n\`\`\`\n\nThe frontend is bound to loopback only. The landing page is available for inspection.\n\n## Limitation\n\nThe existing API was not listening on 127.0.0.1:3001, so protected routes redirect to sign-in and the authenticated dashboard cannot be inspected in this run. Start the already-authorized local API separately only after confirming its database target; do not run migrations or point it at an unintended database.\n`);
write(path.join(docs, 'SLICE_6_16_REMAINING_BLOCKERS.md'), `# SLICE_6_16_REMAINING_BLOCKERS\n\n- Local API/database session unavailable for authenticated dashboard and student-journey checks.\n- Migration 0034 has not been applied; no shared PostgreSQL writes are authorized.\n- 12 pilot references remain pending human review; 0 verified, 0 import-ready, 0 approved and 0 published.\n- Exact responsive viewport matrix and current accessibility/performance checks need a supported authenticated browser runtime.\n- Email, OpenAI and OCR are not configured; no live provider calls were made.\n- Import/publication, public deployment, monitoring ownership and external security review remain separate gates.\n`);
write(path.join(docs, 'SLICE_6_16_FINAL_HANDOFF.md'), `# SLICE_6_16_FINAL_HANDOFF\n\nGenerated: ${now}\n\n## Outcome\n\nThe practical completion dashboard and safe local preview are implemented. Existing catalogue and reviewer controls remain additive and conservative.\n\n## Safety\n\nNo shared database migration/write, reviewer decision persistence, catalogue import/publication, external provider call, cloud operation, deployment or Git push was performed.\n\n## Next owner action\n\nProvide a separately scoped local API/database target or explicit disposable-database authorization for authenticated integration validation. Then run the Slice 6.16 responsive matrix and continue named human-review closure before any lifecycle transition.\n`);

mkdirSync(packet, { recursive: true });
write(path.join(packet, 'README.md'), `# Slice 6.16 Completion Packet\n\nGenerated: ${now}\n\nThis packet contains the truthful completion matrix and offline evidence summary. No database was written and no catalogue record was imported or published.\n`);
json(path.join(packet, 'machine_readable_summary.json'), dashboard);
write(path.join(packet, 'feature_status_matrix.csv'), readFileSync(path.join(docs, 'SLICE_6_16_FEATURE_STATUS_MATRIX.csv'), 'utf8'));
function files(dir) { const out = []; for (const name of readdirSync(dir)) { const file = path.join(dir, name); if (statSync(file).isDirectory()) out.push(...files(file)); else if (name !== 'SHA256SUMS.txt') out.push(file); } return out; }
write(path.join(packet, 'SHA256SUMS.txt'), files(packet).sort().map(file => `${createHash('sha256').update(readFileSync(file)).digest('hex')}  ${path.relative(packet, file)}`).join('\n'));

console.log(JSON.stringify({ generated_at_utc: now, baseline: b, packet, docs: 10 }));
