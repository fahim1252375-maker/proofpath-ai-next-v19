# ProofPath AI V41–V45 Completion Matrix

Last updated: 2026-12-14 (Asia/Dhaka)

> Historical V41–V45 matrix. PR #18 is now merged at `0ddf314c7517405bee430b55fd8f6193c30a7f3c`; it is not still open. The current zero-cost follow-up is branch `codex/proofpath-final-zero-cost-readiness`, implementation commit `7e92f2ad3aae084a276f482ad50719ff81b67070`, draft PR [#19](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/19). See [current final master report](PROOFPATH_FINAL_MASTER_COMPLETION_REPORT.md).

## Baseline and first verification

- V40 PR #14 is merged into `codex/v9-completion-20261208`; merge SHA `1462e4acb67ff40a48ff08f14c518bd829b36e6d`.
- PR #13 is also merged. The older V40 report’s statement that #13 remained open is stale; GitHub currently reports it merged at `bd0521320f9e0169dbb5115ff1dc883bb58ab13b`.
- The dedicated branch `codex/proofpath-v41-v45-final-release` was created from the verified remote merge SHA in a separate worktree. The V39 worktree was left unchanged.
- Fresh local PostgreSQL 16: all 66 migrations applied, second migration run applied zero, and ledger count is 66.
- Baseline build/typechecks pass. Baseline server suite: 67/68 files, 256/257 tests; one CV export integration test exceeded Vitest’s default 5-second timeout. The full integration test file passes 26/26 when allowed 30 seconds and took 5.46 seconds, confirming a narrow timing-budget defect.
- Baseline frontend suite and broad browser QA were already completed on V40. V41–V45 verification will rerun them as changes land.

## Current milestones

| Workstream | Status | Evidence / next verification |
|---|---|---|
| V41 platform integration | IMPLEMENTED; local verification PASS | Build and both TypeScript checks pass. The CV export test has a targeted timeout; server suite passes 291/291 across 80 files. Container has Tesseract English and Poppler; non-root local OCR passed. Intelligence API contract/evidence display fixed. |
| V42 providers | CALENDAR IMPLEMENTATION COMPLETE; live provider verification BLOCKED | Added Google and Microsoft OAuth authorization-code + PKCE, session-bound one-use state, encrypted credentials, token refresh, private generic task events, idempotent sync and local disconnect. Five focused calendar tests pass within the full 291-test suite. No OAuth credentials are present, so provider sandbox calls are not claimed. Existing payment, storage and email adapters remain without sandbox credentials. |
| V43 research/RAG | BLOCKED ON ORIGINAL EVALUATION ASSETS | RAG evaluator recorded `BLOCKED_MISSING_RETRIEVAL_DATASET_OR_LABELS`, with `scores: null`, no database writes and no import/publication. Missing inputs: Slice 6.2 catalogue CSV, Slice 6.20 golden and held-out queries, and Slice 6.23 development calibration queries. All 71 candidates remain review-only. |
| V44 security/performance/operations | SECURITY, DB REHEARSAL AND BROWSER PERFORMANCE PASS | `npm audit` has 0 vulnerabilities. Migrations 0001–0067 replayed idempotently; custom-format backup/restore passed with 67 ledger rows and 3 calendar tables. Atlas test verified lazy loading, one reduced-motion frame and zero offscreen frames. The lazy globe chunk remains 543.62 kB minified / 134.75 kB gzip. |
| V45 staging/release | LOCAL RELEASE QA PASS; PR #18 MERGED; STAGING BLOCKED | PR #18 later merged at `0ddf314c7517405bee430b55fd8f6193c30a7f3c`. The merge did not deploy. Render staging DB isolation remains unverified. The separate follow-up PR #19 is a draft; its current owner/release actions are in the final master and staging reports. |

## Changes started in V41

- Added a focused 15-second timeout budget to the single CV PDF workflow test that the CI run and local baseline reproducibly time out under the 5-second default. Product output and other test budgets are unchanged.
- Added Tesseract English OCR and Poppler PDF conversion utilities to the application container image. The image built successfully, and a non-root container smoke test recognized “ProofPath OCR Sample 4192”.
- Added `openid-client` 6.9.1 (MIT) for maintained OAuth/OIDC discovery, PKCE and token flows, plus Google Calendar and Microsoft Graph event adapters, secure routes, a migration, and a Student Settings panel. No production credentials or database were accessed.

## Migration and restore evidence

- Disposable PostgreSQL database applied migrations 0001–0067; a second run applied zero migrations. The ledger contains 67 entries.
- A custom-format dump of the disposable integration database restored into a fresh local disposable database. The restored schema contains all 67 migration entries and all three calendar tables.
- Local rehearsal dump SHA-256: `2096079b3f63cb248040ff0f4ec83dc6bc22f59d4296411770e0de277d03edea` (`/tmp/proofpath-v41-v45-rehearsal.dump`; not part of the release).

## Current verification

- `npm run build`: PASS (client/server typecheck, Vite build, compiled server build). Existing warning: the lazy `OrbitalAtlasScene` bundle is 543.62 kB minified / 134.75 kB gzip.
- `npm run test:server`: PASS, 80 files / 291 tests.
- Focused calendar provider/OAuth suite: PASS, 2 files / 5 tests (included in the full suite).
- `npm audit --audit-level=moderate`: PASS, 0 vulnerabilities.
- `npm run rag:evaluate`: completed conservatively with a blocked status; no scores or writes.
- Full authenticated responsive/accessibility audit: PASS, 295 checks, 0 failures, 25 accessibility routes, 0 serious/critical violations, Student/Admin role separation verified. Evidence: `artifacts/v41-v45/browser-release-final2/`.
- Focused browser flows: Calendar Settings 6 checks; Intelligence 11; Pathfinder tasks 6; Agency CRM 7; Institution operations 9; Visa/pre-departure 7; Document Intelligence 6; Atlas performance 6; academic shortlist 6. All PASS against synthetic local accounts/data. Evidence is under `artifacts/v41-v45/browser-rerun/` and `artifacts/v41-v45/browser/`.

## Zero-cost follow-up status

- The new follow-up branch adds local Ollama support, an honest 27-capability commercial readiness page, loopback-only backup/restore tools, a RAG human-review template and owner-review-only legal drafts. Source implementation commit `7e92f2ad3aae084a276f482ad50719ff81b67070` is in draft PR #19; both verify and both Gitleaks checks passed on that SHA.
- Final local server suite: 82 files / 299 passed / 2 live-gated skips. The live Ollama and ClamAV tests then passed separately. Current local backup/restore and roadmap browser evidence is in the companion final reports.
- Staging/production remain unverified and untouched. The original RAG label files remain missing; no data import or publication occurred.
