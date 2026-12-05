# Phase 2G verification report

All application source was extracted from the canonical Phase 2F ZIP before modifications. Dates use Asia/Dhaka client context (2026-12-04).

## Results

| Check | Result | Evidence / limits |
|---|---|---|
| Phase 2F baseline production build | PASS | Frontend typecheck, backend typecheck and Vite build; existing OrbitalAtlas >500 kB chunk warning. |
| Fresh PostgreSQL 17.6 migration baseline | PASS | All 20 migrations (`0001`–`0020`) applied on disposable DB. No configured application database used. |
| Phase 2F baseline integration suite | PASS, 21 tests | One test file, 21 passing; actual ZIP differs from the earlier Phase 2F verification report’s 20-test count. |
| Phase 2G frontend/server typecheck and production build | PASS | `npm run build`; existing chunk-size advisory remains. |
| Phase 2G complete integration suite | PASS, 21 tests | Includes admin authorization, importer duplicate/malformed-row and unpublished-staging checks, source review, and database-backed quality dashboard assertions. |
| Actual 30-row source dataset dry-run | PASS | Integration test sends the tranche CSV through admin dry-run; 30 valid, 0 duplicate, 0 invalid. The batch is deleted after the assertion; no catalogue record is imported/published by this check. |
| Dependency audit | PASS | `npm audit --audit-level=moderate` and production-only audit each reported 0 vulnerabilities. |
| Browser responsive smoke | PASS, limited | Chromium at 390×844, 768×1024 and 1440×900 on the public landing page: HTTP 200, no horizontal document overflow, 0 unnamed input/select/textarea/button elements, visible focus outline after Tab; `prefers-reduced-motion` yielded `scroll-behavior:auto`. This is not a complete page-by-page or WCAG audit. |
| WCAG 2.2 AA conformance | NOT CLAIMED | Contrast, screen-reader combinations, authenticated admin/student flows, every modal/table/form and assistive technology were not exhaustively tested. |
| Docker production-image builds | PASS, AMD64 and ARM64 | `docker buildx build --platform linux/amd64` and `--platform linux/arm64` both completed using the production Dockerfile. The AMD64 image was run under emulation on the ARM64 host. |
| Production-container startup and restart/persistence | PASS | AMD64 image reported healthy against a new PostgreSQL 17.6 DB, applied all 20 migrations, survived app restart and PostgreSQL restart, remained healthy, and retained all migration rows in the temporary named volume. Temporary containers/network/volume were removed. |
| Concurrent migrations | PASS | Two runners against a second clean disposable DB both exited successfully; one applied all 20 migrations and the other observed them under the advisory lock. The DB reported PostgreSQL 17.6. |

## Test setup and safety

A separate runtime test used a uniquely named disposable PostgreSQL 17.6 container and volume; both were removed after verification. The integration suite ran against a newly created disposable PostgreSQL 17.6 container with no mounted volume. The initial `tsx` CLI attempt hit sandbox `EPERM` creating its IPC socket, and a direct DB connection was sandbox-denied; the migration module and integration suite completed after running against the isolated DB with approved local-container access. The test source and CSV fixture are retained in the release. No user database, `.env`, or production deployment was queried or modified.
