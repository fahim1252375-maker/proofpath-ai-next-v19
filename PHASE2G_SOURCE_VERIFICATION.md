# Phase 2G source verification and pre-change baseline

This report reflects inspection of the canonical Phase 2F release ZIP before Phase 2G source edits.

## Canonical source

- Archive: `proofpath-ai-phase2f-release-candidate.zip` in the project workspace.
- SHA-256: `ed96db537abd1623e04b52dcad5d02fd2d531a03a2b21c4f9020a1c4224772b7`.
- Archive listing: 100 files; extracted to an isolated `/private/tmp/proofpath-phase2g-source/proofpath-ai-next` directory.
- `package-lock.json` SHA-256: `4e6eb529f8e285a825a8ac7d2750f2314c92ae5695a41a72710c8d93da5a2c15`, matching the existing Phase 2F checkout lockfile. Its `node_modules` was reused read-only through a symlink.
- Reviewed: README, Phase 2F implementation report, Phase 2F source verification, catalogue import guide, package manifest/lock, all migration files, schema, route modules, catalogue importer/reviewer, frontend route composition and integration suite.
- The user-provided Phase 2G instructions are treated as requirements, not project source.

## Source inventory and structure

- React/Vite frontend in `src/`; Express API and PostgreSQL access in `server/src/` and `server/db/`.
- 20 additive SQL migrations are present, numbered `0001_initial.sql` through `0020_saved_search_and_research_integrity.sql`.
- Existing feature modules include authentication, accounts, profiles, applications, opportunities, education catalogue, scholarships, catalogue operations, research, Pathfinder, budgets, test plans, CV Studio, comparison, contact, notifications, copilot and tasks.
- Catalogue entities use UUID identifiers. Programs reference universities; source/evidence rows link to universities or programs; admission requirements reference source records; scholarships have their own source/evidence/requirements; portals link to university/program and a source. Import batches and rows are persisted separately. User data ownership is enforced on personal feature tables.
- Existing CSV importer supports universities, programs, requirements, scholarships, portals and sources. It normalizes and validates fields, detects likely duplicates, checks foreign-key references, dry-runs rows, stages data, and requires a separate administrator review/approval before publication. Import staging is not public publication.
- Existing source verification has freshness states and next-review timestamps. Source and field-level evidence are modeled in the database.

## Baseline checks (before Phase 2G edits)

| Check | Result | Notes |
|---|---|---|
| `npm run build` | PASS | Frontend and server typechecks plus Vite production build. Vite reports the existing OrbitalAtlas bundle chunk above 500 kB. |
| Apply migrations on fresh disposable PostgreSQL 17.6 | PASS | All 20 migrations applied successfully to a new, temporary container; no project/local database was used. |
| `npm run test:server -- --reporter=dot` | PASS, 21 tests | One test file; all 21 tests passed against the disposable database. |

The test runner initially hit an environment `EPERM` opening its IPC socket and the sandbox denied network access to the disposable database. Running the migration module directly and the test suite with the approved isolated test container completed successfully. No existing application source was modified before this report was written.

## Verified discrepancies from earlier report

The Phase 2F source verification file describes 19 migrations and 20 tests. The actual Phase 2F release ZIP contains migrations `0001`–`0020` and 21 integration tests. This Phase 2G report records the packaged source and completed baseline rather than carrying forward the prior report’s counts.

## Baseline catalogue data

This verification deliberately used a fresh disposable database. The integration suite inserts and cleans fixture data. It does not query or alter any user-configured application database, and no real catalogue records were imported or published during baseline verification.
