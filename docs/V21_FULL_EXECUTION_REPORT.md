# ProofPath AI V21 — Full Product Execution Report

Date: 2026-12-10 (Asia/Dhaka)

## Result

**PARTIAL, with local source implementation and verification complete for the safe, available work.** The public catalogue surface and several concrete repository defects were addressed. The missing original research archive, unavailable retrieval labels, unreviewed source evidence, and owner-only production actions remain explicit blockers. No unverified records were published.

## Implemented

- Added public About, global search, university, programme and scholarship directory/detail routes. Search spans all three published-only catalogue APIs; filters cover country, degree and subject. Existing API data determines results, so empty catalogues remain truthful.
- Added responsive navigation, SEO page titles and description metadata, evidence/requirements presentation, and loading, error and empty states.
- Corrected default offline-ingestion inputs to files that exist in this checkout.
- Prevented offline MCP startup from eagerly reading an absent Slice 6.2 CSV. It now uses the surviving review-only preview, marks records as requiring review, and emits neither fabricated citations nor import readiness.
- Replaced a test's missing on-disk PDF dependency with a generated in-memory PDF fixture.
- Made new ingestion outputs unique per run so historical run manifests are not overwritten.
- Changed RAG evaluation to report missing retrieval data and labels as blocked, rather than manufacture scores.
- Added a Playwright route/responsive/accessibility script and a focused MCP regression test.

## Verification

| Check | Result |
| --- | --- |
| Client typecheck | PASS |
| Server typecheck | PASS |
| Production build | PASS; Vite reports the existing 552.28 kB OrbitalAtlas chunk advisory |
| Full server suite | PASS, 34 files / 154 tests, against disposable local PostgreSQL |
| Fresh migration rehearsal | PASS, migrations 0001–0035 against disposable local PostgreSQL |
| Repeated migration rehearsal | PASS; ledger stayed at 35 and latest migration remained 0035 |
| Rollback/transaction probe | PASS; rolled-back table and insert were absent afterward |
| Browser route matrix | PASS; 66 configured routes at widths 1440 and 390; 134 checks, zero route failures, zero horizontal overflow, zero uncaught page/console errors or unexpected HTTP responses; synthetic student sign-up/sign-in, admin APIs remained forbidden |
| Accessibility checks | Axe run on seven representative public/auth pages: zero violations after contrast fixes |
| Runtime JavaScript errors | Zero uncaught page errors in the browser pass |
| Research ingestion | PASS, review-only; 5 inputs, 629 valid normalized rows, 175 duplicate findings, 546 review-required findings, 8,269 lineage rows; no database writes |
| RAG evaluation | BLOCKED as expected; source CSV and all three labelled query sets missing; no scores claimed |
| Dependency audit | PASS; no moderate-or-higher production dependency advisories reported |

Browser requests to deliberately invalid detail UUIDs returned HTTP 400, and the synthetic non-admin account received expected 403 responses from administrator APIs. The route QA records those outcomes as expected authorization/input-validation behavior. No admin-authentication bypass was used. The latest route and interaction result is `artifacts/v21/browser-2026-12-10T17-12-20-937Z/route-qa.json`.

Gitleaks scanned the checkout. It reported generic-key patterns in deterministic ingestion record IDs, historical candidate-key fields and an existing review-asset script; review of the finding classes showed no credential material. No secret values were copied into this report. `git diff --check` passed.

## Research and database boundaries

The retained inventory is 30 universities, 25 programmes, 16 scholarships/awards and 71 candidates. There are 52 unresolved items, 161 original quality findings, four historical duplicate relationships and one quarantined NUS conflict. No candidate was automatically verified, approved, imported or published. No shared Neon database was queried or modified in this execution. Migration and integration checks used a disposable local PostgreSQL container only.

The original 44-file research ZIP and its external checksum were not found. The checked-in V21 reconstructed evidence ZIP is labelled as reconstructed and derivative. It does not recreate the missing original bytes. See [source reconciliation](V21_SOURCE_RECONCILIATION.md) and [remaining limitations](V21_REMAINING_LIMITATIONS.md).

## Deployment and release

Render was inspected read-only. Staging remains live on `526b591d4415182c145719ee207dd865211a666a`, with auto-deploy disabled. No Render setting or deployment was changed. The feature branch is `codex/v21-full-product-20261210`. The reconstructed evidence bundle is `release/proofpath-ai-v21-reconstructed-research-evidence.zip`; its external SHA-256 file is adjacent.

## PR review follow-up

The first GitHub CI runs exposed a timezone-dependent integration assertion for PostgreSQL `DATE`. The test now compares the canonical date string, and its slow application-import test has an explicit timeout. Review also corrected public search filter state restoration during browser history navigation and removed a duplicate degree option while adding the retained `undergraduate` filter value. Final follow-up checks passed: 34 server test files / 154 tests, client/server typechecks, production build, and 66 routes / 134 viewport checks plus filter interaction checks with zero reported failures.
