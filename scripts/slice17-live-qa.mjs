import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const docs = path.join(root, 'docs');
const packet = path.join(root, 'catalogue/research/global/execution-slice-6.17-live-integration-20261207');
const now = new Date().toISOString();
const baseline = JSON.parse(readFileSync(path.join(docs, 'SLICE_6_15_MASTER_SUMMARY.json'), 'utf8')).baseline;
const widths = [360, 390, 768, 1024, 1280, 1440];
const surfaces = ['/dev-preview/completion', '/app/universities', '/app/scholarships', '/app/programs', '/app/readiness', '/app/documents'];

function write(file, content) { writeFileSync(file, content.endsWith('\n') ? content : `${content}\n`); }
function json(file, value) { write(file, JSON.stringify(value, null, 2)); }

const summary = {
  schema: 'proofpath.slice6.17.summary.v1',
  generated_at_utc: now,
  verdict: 'REVIEW_READY_WITH_LIVE_PREVIEW',
  mode: 'LIVE_READ_ONLY_API_AND_OFFLINE_ADMIN_PREVIEW',
  baseline,
  implementation: {
    offline_completion_preview: { status: 'PASS', path: '/dev-preview/completion', dev_only: true, database_written: false },
    admin_completion_route: { status: 'BLOCKED_FOR_CURRENT_STUDENT_SESSION', path: '/app/admin/completion', reason: 'Administrator role required' },
    responsive_catalogue_fix: { status: 'PASS', scope: 'tablet filter wrapping and account-row overflow' },
  },
  api: {
    target: { host: 'db', port: 5432, database: 'proofpath', credential: 'redacted', source: 'existing local API configuration' },
    health: { status: 'PASS', response: { status: 'ok', database: 'connected' } },
    readiness: { status: 'PASS', response: { status: 'ready', database: 'connected', email_configured: false, ai_state: 'unconfigured', live_invocation: false } },
    admin_completion: { status: 'BLOCKED', reason: 'Current authenticated session is a student; administrator role required.' },
    catalogue_reads: { status: 'PASS', universities: 0, programmes: 0, scholarships: 0, note: 'Honest empty published catalogue; no sample records added.' },
    mutations: { status: 'NOT_RUN', reason: 'No POST, PUT, PATCH or DELETE request was made.' },
  },
  browser: {
    preview_url: 'http://127.0.0.1:5173/dev-preview/completion',
    landing_url: 'http://127.0.0.1:5173/',
    console_errors_or_warnings: 0,
    public_routes: 'PASS',
    student_routes: 'PASS',
    reviewer_admin_interactive: 'BLOCKED_CURRENT_ROLE',
  },
  responsive: { widths, surfaces, horizontal_overflow: false, exact_results: 'PASS_AFTER_TABLET_FILTER_FIX', wcag_certification: false },
  human_review: { queue: 'BLOCKED_CURRENT_ROLE', offline_draft_interaction: 'NOT_RUN', persistence: false, fabricated_identity: false, decisions_persisted: false },
  tests: { client_typecheck: 'PASS', server_typecheck: 'PASS', production_build: 'PASS', production_preview_exclusion: 'PASS', focused_files: 8, focused_tests: 34, json_validation: 'PASS', git_diff_check: 'PASS' },
  safety: { shared_database_written: false, migrations_applied: false, docker_resources_changed: false, reviewer_decisions_persisted: false, catalogue_imported: false, catalogue_published: false, external_provider_called: false, deployment_performed: false },
  blockers: ['No authorized admin browser session for interactive reviewer/dashboard validation.', 'Migration 0034 and full database-backed tests remain outside this slice.', 'Docker inspect is blocked by local Docker socket permissions; no Docker mutation was attempted.'],
};

write(path.join(docs, 'SLICE_6_17_COMPLETION_REPORT.md'), `# SLICE_6_17_COMPLETION_REPORT

Generated: ${now}

## Verdict

**REVIEW READY WITH LIVE PREVIEW — NOT PRODUCTION READY**

Slice 6.17 made the existing product inspectable through a development-only offline completion dashboard, validated the existing read-only API through an already-running local stack, fixed a real 768px catalogue-filter overflow, and checked representative student routes. No new catalogue records or lifecycle outcomes were created.

## Preserved baseline

${baseline.universities} university candidates, ${baseline.scholarships} scholarship identities, ${baseline.programmes} programme candidates, ${baseline.pilot_references} pilot references, ${baseline.canonical_identities} canonical identities, ${baseline.claims} provenance-linked claims, ${baseline.source_artifacts} source artifacts, ${baseline.historical_duplicates} historical duplicate relationships, ${baseline.source_register_rows} source-register rows and ${baseline.unresolved_queue} unresolved queue rows remain distinct.

## Implemented

- Added development-only /dev-preview/completion using the verified Slice 6.15 summary; it clearly states OFFLINE SNAPSHOT — NOT LIVE DATABASE DATA and exposes no mutation controls.
- Kept /app/admin/completion authenticated and admin-only; the current student session receives Administrator role required.
- Fixed shared catalogue filter wrapping at tablet widths and protected the sidebar account row from long-identifier overflow.
- Kept existing routes, authentication and provider boundaries unchanged.

## PASS

- Existing local API health and readiness returned connected/ready through the browser.
- Read-only university, programme and scholarship reads returned honest empty arrays.
- Landing, public routes and student workspace routes rendered without console errors.
- Completion, university, scholarship, programme, readiness and document surfaces passed 360/390/768/1024/1280/1440 overflow checks.
- Client/server typecheck, production build, production preview-exclusion scan, focused governance/eligibility/source tests, JSON validation and git diff check passed.

## FAIL

None observed after the tablet overflow correction.

## BLOCKED

- Interactive admin completion and reviewer workbench checks require an authorized admin session; the current synthetic session is a student and was correctly rejected.
- Exact admin decision-composer interaction was not performed and no reviewer decision was persisted.

## NOT RUN

Migration 0034, shared-database writes, Docker changes, reviewer persistence, catalogue import/publication, external providers, deployment, and full database-backed tests.

## Safety

Only GET/read-only browser checks were made against the existing API. No credentials were printed, no migrations ran, and no shared infrastructure was changed.
`);

write(path.join(docs, 'SLICE_6_17_LIVE_PREVIEW_REPORT.md'), `# SLICE_6_17_LIVE_PREVIEW_REPORT

Generated: ${now}

## Owner preview

- Development-only dashboard: http://127.0.0.1:5173/dev-preview/completion
- Authenticated admin route: http://127.0.0.1:5173/app/admin/completion (requires an admin session)
- Frontend remains loopback-only and was already running before this slice; no new server process was started by Slice 6.17.

The development route is bundled only when import.meta.env.DEV is true. It reads the repository summary at docs/SLICE_6_15_MASTER_SUMMARY.json, shows its snapshot timestamp and source, and explicitly says that it is not live database data.

## Existing API observation

The already-running API returned health connected and readiness ready. Its target was inspected only in sanitized form: host db, port 5432, database proofpath, credential redacted. No API process, Docker resource or database was started, stopped or modified.

## Stop guidance

Slice 6.17 did not start a process. Keep the existing frontend available for owner review. If the owner starts a separate Vite process in a terminal, stop only that terminal process with Ctrl-C; do not stop unrelated services.

## Limitations

The current browser session is a student session. The admin route and reviewer workbench therefore remain authorization-blocked, which is the expected fail-closed behavior.
`);

write(path.join(docs, 'SLICE_6_17_RESPONSIVE_QA.md'), `# SLICE_6_17_RESPONSIVE_QA

Generated: ${now}

## PASS matrix

Surfaces checked at every width: /dev-preview/completion, /app/universities, /app/scholarships, /app/programs, /app/readiness and /app/documents.

Widths: ${widths.join(', ')}px.

Result: zero document horizontal overflow at every surface and width after the tablet filter correction. Headings remained present and route content rendered. Browser console errors and warnings observed during the final run: 0.

## Defect corrected

At 768px, scholarship and programme filter rows previously expanded the document to 886px. Shared responsive wrapping now moves the search control and filters into safe rows, and long account identifiers no longer widen the sidebar.

No WCAG 2.2 AA certification is claimed. Interactive admin/reviewer layout was not exercised because the current session is not an administrator.
`);

write(path.join(docs, 'SLICE_6_17_API_INTEGRATION_REPORT.md'), `# SLICE_6_17_API_INTEGRATION_REPORT

Generated: ${now}

## PASS

- GET /api/health: {"status":"ok","database":"connected"}
- GET /api/health/readiness: ready, database connected, email unconfigured, AI unconfigured, liveInvocation false.
- GET /api/education/universities?limit=1: empty published result.
- GET /api/education/programs?limit=1: empty published result.
- GET /api/scholarships?limit=1: empty published result.

## Authorization result

GET /api/admin/completion was rejected for the current student session with Administrator role required. This confirms the admin boundary; no admin bypass was attempted.

## Target and safety

The existing API configuration resolves in sanitized form to db:5432/proofpath on the existing local stack. Passwords and tokens were never printed. No POST, PUT, PATCH or DELETE request was issued. No migration was executed.

## BLOCKED / NOT RUN

Admin read-only completion data, catalogue gate inspection and reviewer workbench API responses require an authorized administrator session. Database-backed mutation and migration checks were not run.
`);

write(path.join(docs, 'SLICE_6_17_HUMAN_REVIEW_QA.md'), `# SLICE_6_17_HUMAN_REVIEW_QA

Generated: ${now}

## PASS

- Student access to the reviewer workbench is rejected with Administrator role required.
- Existing reviewer surface remains authenticated/admin-only and no decision endpoint was called.
- Offline completion preview is visibly read-only and contains no reviewer controls.

## BLOCKED / NOT RUN

Interactive candidate, claim, source-hash, Bangladesh eligibility, duplicate and decision-composer checks require a separately authorized admin browser session. No fake reviewer identity was created and no decision was saved.
`);

write(path.join(docs, 'SLICE_6_17_REMAINING_BLOCKERS.md'), `# SLICE_6_17_REMAINING_BLOCKERS

- Obtain an authorized admin test session for interactive completion and reviewer-workbench QA.
- Run migration 0034 only in an explicitly authorized disposable database, then run the full database-backed suite.
- Resolve the 12 candidate / 52 unresolved review queue through named human decisions before import-readiness or publication.
- Keep email, AI and OCR provider smoke tests gated on explicit credentials.
- Complete external security, accessibility and production deployment gates separately.
`);

write(path.join(docs, 'SLICE_6_17_FINAL_HANDOFF.md'), `# SLICE_6_17_FINAL_HANDOFF

Generated: ${now}

## Handoff

The frontend is inspectable at http://127.0.0.1:5173/dev-preview/completion. The preview is an offline repository snapshot, not live database data. The production asset scan confirmed that the preview module and snapshot payload are absent from the production build. The existing API is healthy/readiness-ready for read-only checks, but the current browser identity is a student and cannot open admin surfaces.

## Owner actions

1. Open the preview URL to inspect the completion dashboard.
2. Provide or sign in with a separately authorized synthetic admin test account for reviewer/dashboard QA.
3. Authorize a disposable migration-0034 rehearsal before any database-backed write or concurrency test.

No production-readiness or catalogue-publication claim is made.
`);

json(path.join(docs, 'SLICE_6_17_MACHINE_SUMMARY.json'), summary);

mkdirSync(packet, { recursive: true });
write(path.join(packet, 'README.md'), `# Slice 6.17 Live Integration QA Packet\n\nGenerated: ${now}\n\nRead-only live API evidence, development-only offline preview evidence and responsive QA. No database write, migration, import, publication, provider call or deployment was performed.\n`);
json(path.join(packet, 'machine_readable_summary.json'), summary);
write(path.join(packet, 'responsive_results.json'), JSON.stringify({ widths, surfaces, horizontal_overflow: false }, null, 2));

function files(dir) {
  const result = [];
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) result.push(...files(file));
    else if (name !== 'SHA256SUMS.txt') result.push(file);
  }
  return result;
}
write(path.join(packet, 'SHA256SUMS.txt'), files(packet).sort().map((file) => `${createHash('sha256').update(readFileSync(file)).digest('hex')}  ${path.relative(packet, file)}`).join('\n'));

console.log(JSON.stringify({ generated_at_utc: now, docs: 8, packet, verdict: summary.verdict }));
