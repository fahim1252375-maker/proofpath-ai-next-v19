# Phase 2F implementation and verification report

## Outcome

Phase 2F core product work is implemented in the Phase 2E source. Saved searches now support four discovery categories, persisted filters and sorting, edits, duplicate handling and owner scoping. The Research Library supports normalized URL uniqueness, full-field edits, filtering, tags, pagination and status tracking. Account export includes the new fields through its existing `SELECT *` export queries.

The implementation adds migration `0020_saved_search_and_research_integrity.sql` and serializes migrations with a PostgreSQL advisory lock. It does not rewrite earlier migrations. No catalogue records were added or published.

## Implemented

### Saved searches

- Added category-scoped searches for opportunities, scholarships, universities and programs, with validated filters and supported sort orders.
- Added direct “Save search” controls to all four discovery pages. Saved filters and sort order are persisted in `search_config` and restored when a search is reopened.
- Added saved-search create, edit, open and delete flows. Duplicate names and duplicate category/configuration pairs return `409`; a different account cannot read, edit or delete another user’s search.
- Preserved the legacy opportunity-search fields so existing records and clients continue to work.
- Added scholarship sort handling for deadline and title.

### Research Library

- Added generated `normalized_url` and an owner-scoped unique index. URL normalization removes fragments, normalizes scheme/host/default ports and trailing path slashes, and preserves query strings.
- Restricted sources to HTTP(S) and rejected URLs with embedded credentials.
- Added owner-scoped text, status and tag filters, distinct tag choices, pagination, editing for title/URL/organization/source type/status/notes/tags, and existing delete/status flows.
- Duplicate normalized URLs return `409`, including when the database error is wrapped by Drizzle.

### Data export and runtime

- The existing account export already selects all user-owned `research_items` and `saved_searches`; those rows now include normalized URLs and complete saved-search configuration. Integration coverage verifies both appear in the export.
- Added a PostgreSQL advisory lock around the complete migration run so multiple app replicas do not race on schema creation or migration bookkeeping.
- Changed the Docker runtime to Node 22, matching CI. It installs Playwright’s Chromium headless shell for PDF generation and runs as the non-root `node` user.
- Reduced the built image from 3.72 GB to 1.54 GB by removing a recursive ownership-copy layer and installing only the headless shell required for server-side PDF export.

### Catalogue readiness

- Reviewed the existing CSV import workflow rather than replacing it. Its templates cover universities, programs, requirements, scholarships, portals and sources; validation checks required fields, HTTP(S) URLs, ISO-like country/currency formats, date/number ranges and referenced records. Imports report duplicates and stage items as unpublished and unverified. The integration suite exercises dry-run, duplicate detection, malformed rows, student access denial and later review.
- Added header-only CSV templates for universities, programs, requirements and scholarships, plus an evidence checklist in `catalogue/IMPORT_GUIDE.md`. No example rows were added. The supplied archives still contain no 25-lead dataset or authoritative lead CSVs, so no catalogue records were imported or published.

## Verification

| Check | Result | Evidence and limits |
| --- | --- | --- |
| Source lineage and baseline | **PASSED** | See [Phase 2F source verification](PHASE2F_SOURCE_VERIFICATION.md). Phase 2D had migrations 0001–0010 and 15 integration tests; Phase 2E had migrations 0001–0019 and 20 tests. No earlier test case was removed. |
| Frontend/backend production build | **PASSED** | `npm run build` passed frontend and server typechecks plus Vite build. Existing OrbitalAtlas chunk-size advisory remains. The final Docker rebuild also ran this command successfully. |
| API integration suite | **PASSED — 21/21** | Ran against a separate, clean PostgreSQL 17.6 Docker database. Added checks for normalized URL collision handling, item edits, filters/tags, pagination metadata, saved category/config/sort round trips, duplicate configuration, invalid sorting, ownership and account export. |
| Clean database startup | **PASSED** | The production image started against a fresh PostgreSQL 17.6 database and applied migrations 0001–0020. The app health endpoint reported `{"status":"ok","database":"connected"}`. |
| Migration lock with two workers | **PASSED** | Two migration runners were launched concurrently against a second empty database. One applied all 20 migrations; the other waited and exited successfully without duplicate migration work. |
| Runtime authentication and UI | **PASSED** | Signed into a test-only account in the isolated database. Added a Research Library record, created and edited a program search, and reopened it with query, country, degree, subject and sort settings restored. Accessibility tree exposed labels and actionable controls. |
| Container PDF export | **PASSED** | Authenticated CV export from the production container returned a valid PDF (16,338 bytes) using the installed headless shell. The disposable CV was removed. |
| Dependency audit during Docker install | **PASSED** | `npm ci` audited 206 packages and reported 0 known vulnerabilities. This is the lockfile dependency audit, not a full static-analysis or penetration test. |
| CORS and CSRF | **PASSED** | Allowed origin preflight returned 204 with credentials and the expected allow headers. A disallowed origin received no `Access-Control-Allow-Origin`. Integration tests reject missing CSRF tokens and cross-origin state-changing requests. |
| Restart and persistence | **PASSED** | App restart retained the test saved search, Research Library item and all 20 migration records. Restarting PostgreSQL caused the app container to restart and return healthy against the retained volume. |
| Catalogue/data readiness | **PASSED — empty baseline** | Before Phase 2F changes, the configured local database had 0 universities, programs, scholarships, opportunities and Research Library rows; normalized duplicate URL count was 0. Supplied archives contained no CSV lead dataset or `catalogue/research/phase2-tranche-001/`. No catalogue data was invented or published. |

## Not run or unverified

- Responsive breakpoint checks and a dedicated screen-reader/keyboard audit were not run. Basic labels and controls were checked in the desktop accessibility tree.
- No real production database was available. Existing normalized URL duplicates in an external production database remain unverified; the unique-index migration will correctly stop rather than merge or delete conflicting user records.
- The initial MCR Playwright image pull was impractically slow. The Dockerfile was moved to Node 22 with the required headless browser runtime; the replacement image was built and exercised locally on the host’s ARM64 Docker architecture. A separate AMD64 build was not run.
- No external catalogue lead source, deployment environment or production credentials were provided. The real-data review and approval-before-publication workflow remains required before the directories can display global records.

## File-change inventory

- `Dockerfile` — Node 22 runtime, Chromium headless shell, non-root user; removed the image ownership copy-up layer.
- `README.md` — updated migration/runtime facts, security/deployment notes and data-template guidance.
- `PHASE2F_SOURCE_VERIFICATION.md` — pre-change archive and baseline reconciliation.
- `PHASE2F_IMPLEMENTATION_REPORT.md` — this implementation and verification record.
- `server/db/migrations/0020_saved_search_and_research_integrity.sql` — normalized research URL uniqueness and category-scoped saved-search fields.
- `server/db/schema.ts` — schema declarations for migration 0020.
- `server/db/migrate.ts` — advisory lock for serialized migration startup.
- `server/src/modules/research/routes.ts` — saved-search validation/edit/ownership and Research Library search/edit/pagination/URL integrity.
- `server/src/modules/scholarships/routes.ts` — supported title/deadline sorting.
- `server/test/integration.test.ts` — normalized URL, filtering, saved-search config/sort, ownership and export regression coverage.
- `src/components/SaveSearchButton.tsx` — direct category search save control.
- `src/components/Workspace.tsx` — opportunity save action and saved-filter restoration.
- `src/components/ScholarshipPages.tsx` — scholarship saved-search action and restored filters.
- `src/components/DiscoveryPages.tsx` — university/program save actions and restored filters.
- `src/components/ResearchPages.tsx` — Research Library filters/edit/pagination and full saved-search management.
- `catalogue/IMPORT_GUIDE.md` — source/evidence and publication checklist.
- `catalogue/templates/universities.csv`, `catalogue/templates/programs.csv`, `catalogue/templates/requirements.csv`, `catalogue/templates/scholarships.csv` — header-only importer templates.

## Migration inventory

| Migrations | Phase 2F treatment |
| --- | --- |
| `0001`–`0019` | Preserved unchanged from the Phase 2E source. |
| `0020_saved_search_and_research_integrity.sql` | New additive migration for normalized URL uniqueness and saved-search configuration. Applied successfully on clean PostgreSQL 17.6. |
| `0021`–`0022` | Not present in the supplied Phase 2D, Phase 2E or CV/QA ZIPs; not recreated from unverified claims. |

## Verification commands and procedures

- `npm run build` — passed frontend typecheck, backend typecheck and Vite production build. Also ran successfully as the final `RUN npm run build` step in the Docker image.
- `DATABASE_URL=<isolated PostgreSQL 17.6 test database> npm run test:server -- --reporter=dot` — **21/21 passed**. The test database was a fresh isolated Docker volume; connection credentials are intentionally omitted from this report.
- `docker compose -p proofpath-phase2f-check -f /private/tmp/proofpath-phase2f-compose.yaml up --build -d` — built and started the clean database/app. After image-size optimization, the app service was rebuilt with `docker compose -p proofpath-phase2f-check -f /private/tmp/proofpath-phase2f-compose.yaml up --build -d app`.
- Two concurrent invocations of `DATABASE_URL=<isolated PostgreSQL 17.6 race database> npm run db:migrate` — one applied all migrations and one exited after acquiring the lock and observing no pending migrations.
- `curl --request OPTIONS --header 'Origin: http://127.0.0.1:18082' --header 'Access-Control-Request-Method: POST' --header 'Access-Control-Request-Headers: X-CSRF-Token,Content-Type' http://127.0.0.1:18082/api/tasks` — allowed preflight returned 204 and the exact CORS headers. A request with `Origin: https://evil.example` returned no allow-origin header.
- Browser procedure — logged into the disposable test account, added a research source, created/edited a saved Academic Programs search and reopened it. The visible URL and form values restored query, country, degree, subject and sort.
- `node /private/tmp/proofpath-phase2f-pdf-smoke.mjs` — authenticated CV export through the production container returned a valid PDF signature (16,338 bytes).
- `docker compose -p proofpath-phase2f-check -f /private/tmp/proofpath-phase2f-compose.yaml restart app` and `... restart db` — app became healthy again and retained test records/migration history.
- `python3` ZIP build/verification procedure and `unzip -t proofpath-ai-phase2f-release-candidate.zip` — archive integrity and extraction passed; required source/report/template files are present, and `.env`, `node_modules`, `dist`, test databases and temporary files are excluded.

## Security findings and remediation

- Research Library routes restrict data access to the authenticated owner. Input validation accepts HTTP(S) URLs only, rejects URL credentials, normalizes default ports/fragments/trailing path slashes, and enforces uniqueness per owner without deleting existing records.
- Saved-search filter keys and sort values are allowlisted by discovery category. Reads, edits and deletes include the owner ID. Cross-account mutation attempts return not-found responses.
- The first new duplicate-URL test found PostgreSQL error code `23505` nested under Drizzle's `cause`, which initially yielded HTTP 500. Error unwrapping now translates duplicate conflicts to HTTP 409; the regression test passes.
- CORS remains an exact-origin allowlist, and CSRF/Origin checks remain enabled. Allowed and disallowed origin behavior was tested; the existing integration case also rejects missing-token and cross-origin state-changing requests.
- The production image runs as `node`; secure cookies remain enabled by default. The production Compose file does not expose PostgreSQL publicly. The release archive excludes `.env` and test credentials.
- No unresolved critical security issue was found in the changed paths. This was not an external penetration test or a production infrastructure review.
- The lockfile install reported zero known dependency vulnerabilities; source-level static analysis and external penetration testing were not run.

## Catalogue and data quality report

- Pre-change local inventory: universities **0 total / 0 published**; programs **0 / 0**; scholarships **0 / 0**; opportunities **0 / 0**; Research Library rows **0**; normalized duplicate URLs **0**.
- Supplied ZIP inventory: no 10/10/5 research-lead CSV dataset and no `catalogue/research/phase2-tranche-001/` directory. No missing lead file could be recovered from those archives.
- The existing admin importer stages data as unpublished/unverified and supports CSV validation, URL/reference checks, duplicate screening and review before publication. Added header-only templates do not count as catalogue records.
- No verified global coverage figure can be stated. The student directories remain empty until real, source-backed entries pass administrator review.

## Known limitations

- No current official source dataset was supplied, so this release improves intake readiness but does not populate discovery directories.
- Duplicate URL collisions in any real production database were not inventoried. The migration will fail rather than merge or remove conflicting user data; preflight and resolve such duplicates before applying it to a non-empty deployment.
- Desktop UI basics and accessible labels were inspected. Responsive breakpoint, contrast, full keyboard, screen-reader, tablet and mobile evaluations were not run; no WCAG conformance claim is made.
- The local Docker image was built on ARM64. The CI target is Node 22, but a separate AMD64 build was not run.
- Currency conversion, email/password-reset delivery and automated notification delivery remain unimplemented/unverified and are not represented as live features.
- No live deployment, production database, real credentials, backups or operational monitoring were tested.

## Recommended next development stage

Collect official university, program and scholarship sources for a defined initial country set; prepare rows using the new templates; dry-run and resolve duplicate/error reports; have an administrator review evidence and approve publication; then measure directory counts and freshness from the actual database. Follow that with breakpoint-focused mobile/tablet testing and a separate AMD64 production-image build in CI.

## Discrepancy reconciliation

- The supplied Phase 2D and Phase 2E archives do not contain migrations 0020–0022. Those numbers are not evidence of missing changes in the supplied archive history.
- The supplied Phase 2E archive contains 20 integration tests, not 24 plus a failure. The Phase 2F suite now contains 21 tests; 20 passed before the new coverage was added and all 21 pass after the fix.
- Neither supplied archive contains the previously reported currency conversion/BDT module. Currency fields are present for budget, tuition and award amounts, but no FX conversion endpoint or date behavior was found.
- The earlier failed duplicate-URL assertion exposed that Drizzle wraps PostgreSQL error codes. That handling is fixed and covered by the passing 21-test run.

## Release contents

The updated release archive includes source, migration 0020, tests, `PHASE2F_SOURCE_VERIFICATION.md` and this report. It excludes local `.env`, `node_modules`, `dist`, local databases and temporary Docker test data.
