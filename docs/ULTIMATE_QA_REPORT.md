# ProofPath AI — Ultimate QA report

## Reproducible local checks

| Check | Result |
| --- | --- |
| Client TypeScript | PASS via `npm run build` |
| Server TypeScript | PASS via `npm run build` |
| Production client/server build | PASS; Vite 8.4.1, 2,273 modules transformed |
| Bundle advisory | `three.module` 742.28 kB minified / 187.43 kB gzip; app entry 300.79 kB / 93.95 kB gzip |
| Server tests | PASS: 45 files, 201 tests on dedicated loopback-only `proofpath_test_v27` |
| Migration rerun | PASS: two consecutive runs exited 0; local ledger stayed at 37 rows with `0037_commercial_crm_pilot_foundations.sql` last |
| Browser routes/auth | PASS: 281 checks, zero failures; synthetic Student and Administrator sessions verified |
| Axe | PASS: 22 routes, zero reported violations across `wcag2a`, `wcag2aa` and `wcag21aa` tags |

The test and browser process used the isolated local Docker test PostgreSQL container. No test used shared Neon. AI, email, Tavily and other provider keys were removed from the browser QA child environment; discovery was explicitly disabled. Test accounts used `proofpath.invalid` and were cleaned up by the browser script.

The Student was denied both `/app/admin/research-review` and `/api/admin/research-review/packet`. The Administrator was verified on admin routes, and the updated AI operations panel was visibly present on `/app/admin/analytics`. Six widths were exercised on responsive route sets: 360, 390, 768, 1024, 1280 and 1440 px. The updated mobile and desktop admin analytics screenshots are `artifacts/ultimate-release/browser-run-20261212-b/admin-_app_admin_analytics-390.png` and `...-1440.png`; the complete ten-image set and machine-readable report are in that directory. Screenshots display temporary synthetic accounts and local test-database totals, not real users or product traction.

## Retrieval evaluation

`npm run rag:evaluate` returned `BLOCKED_MISSING_RETRIEVAL_DATASET_OR_LABELS`. The original Slice 6.2 CSV and versioned golden, held-out and development query sets are absent. The 71-candidate review preview was not used as an evaluation label set. The run wrote `artifacts/rag-evaluations/run-2026-12-12T05-49-35-529Z/evaluation_status.json`, with `scores: null`, `database_written: false`, `import_performed: false` and `publication_performed: false`. The evaluator now writes versioned run outputs instead of overwriting historical V21 research reports.

## Service checks

- **Neon:** read-only inspection only. Migration ledger ends at `0035_persistent_ingestion_staging.sql`; migrations `0036`/`0037` are not applied. Existing research batch invariants were read and confirmed; public catalogue totals remain zero.
- **Render:** service still targets `codex/v9-completion-20261208`, auto-deploy off, deployed SHA `d0aefcd4bf42c4327f32f4d9440c7cbf1c05a68e`. Both `/api/health` and `/api/health/readiness` timed out after 12 seconds.
- **Resend:** no domains returned; delivery unverified and no email sent.
- **Framer:** no ProofPath project returned.

## Limits

No actual model/tool invocation, live RAG accuracy benchmark, external MCP client, live delivery, populated catalogue browser search, user study, authenticated staging session, physical-device performance test, full WCAG 2.2 AA audit, load test or penetration test was completed. Therefore no provider-live, publication-ready, tenant-ready or production-ready claim is made.
