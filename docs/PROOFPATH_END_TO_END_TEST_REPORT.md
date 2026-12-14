# ProofPath AI End-to-End Test Report

Date: 2026-12-14 (Asia/Dhaka)
Branch: `codex/proofpath-final-zero-cost-readiness`
Base SHA: `0ddf314c7517405bee430b55fd8f6193c30a7f3c`
Implementation commit: `7e92f2ad3aae084a276f482ad50719ff81b67070`
PR: [#19 draft](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/19)

## Results

- `npm run build`: PASS; client/server typechecks, Vite production build and compiled-server build. Existing Atlas chunk warning is documented in the performance report.
- `npm run test:server` on the disposable local PostgreSQL service: 82 files passed; 299 passed, 2 live-gated tests skipped by default.
- Focused UI, migration-runner and provider tests: 3 files, 23 passed.
- Live local Ollama authenticated integration: 1/1 passed with the already-installed local model.
- Live local ClamAV document queue integration: 4/4 passed. The direct scanner smoke accepted a clean fixture, detected the EICAR test signature and returned `not_configured` when disabled.
- Commercial readiness browser test: 27 modules, six responsive widths, search/filter/reset PASS, no overflow, no Axe violations and no runtime errors.
- Migration 0066→0067, repeat no-op, SHA-verified local backup and restore: PASS.
- `npm audit --audit-level=moderate`: 0 vulnerabilities.
- RAG evaluation: intentionally blocked with null scores and no writes/import/publication because original labels and catalogue inputs are missing.

## Setup corrections recorded

The first focused commands for migration runner and upgrade smoke omitted `DATABASE_URL` and exited before the test logic. The first Ollama live invocation omitted `AI_MODEL`. The first ClamAV queue invocation omitted `DOCUMENT_MALWARE_SCAN_ENABLED`, `CLAMAV_HOST` and `CLAMAV_PORT`. Correctly configured local reruns passed. The upgrade rehearsal also requires an initial empty database; the named disposable DB was recreated after an earlier run left it at 67. A backup attempt pointed at `proofpath_restore_test` and was intentionally refused by the database allowlist; backup from `proofpath_test` passed.

Earlier merged V41–V45 browser/backup/restore evidence is retained in its reports. This current pass did not run external provider sandboxes, staging tests, real customer notifications/payments, or catalogue publication.
