# ProofPath AI Phase 2E implementation report

## Source verification

The provided `proofpath-ai-next-cv-qa-latest.zip` was extracted separately before edits. The in-workspace `proofpath-ai-next/` source matched the archive (excluding local `.env`, dependencies and build output), so implementation was made in that source copy; the ZIP itself was not modified.

The archive contains migrations `0001`–`0019`, not `0001`–`0022`. The configured PostgreSQL server is **17.6** and has all 19 included migrations applied. There is no currency module or exchange-rate API in the supplied source. There is no `catalogue/` research-lead directory or CSV dataset in the archive. The existing catalogue import/review workflow is implemented, but it has no attached lead data to import. The supplied `BUILD_AUDIT.md` is a prior assessment; its deployment notes are superseded by the changes below.

## Implemented

- Added a single-origin production container path. The API serves the built SPA, retains Helmet CSP headers, exposes a database health endpoint, and runs migrations before startup. Added PostgreSQL 17.6 production Compose, Docker ignore rules, CI, setup and deployment instructions, and a complete environment template.
- Made API binding configurable. Development defaults to loopback; production defaults to `0.0.0.0`. `TRUST_PROXY_HOPS` is an explicit integer from 0 to 5. Optional CORS accepts exact configured origins; same-origin deployment remains the default, and CSRF Origin/token checks remain active.
- Restricted Research Library create and edit URLs to credential-free HTTP/HTTPS URLs. Added negative-path regression cases for `javascript:`, `data:`, `file:`, FTP and embedded credentials.
- Removed the opportunity expiry `UPDATE` from public GET. Search, detail, saved and eligibility paths filter expired records without writing. Added `npm run maintenance:expire-opportunities` for an external scheduler.
- Added per-IP CV export rate limiting (5 exports per 15 minutes), a two-export process concurrency cap, and privacy-safe structured failure logs. The response remains generic and retryable if Chromium or PDF generation is unavailable.
- Extended account JSON export with Research Library records, saved searches, study budgets and items, test plans and sessions, Pathfinder preferences and recommendations, and Compare Lab entries. These are all filtered by the authenticated owner. The schema has no `student_scholarship_shortlist` table to export.
- Added regression coverage for dangerous research URL schemes, read-only opportunity GET expiry behavior, account-export inclusion, and existing CV PDF generation.

## File changes

- Added: `Dockerfile`, `compose.production.yaml`, `.dockerignore`, `README.md`, `.github/workflows/ci.yml`, `server/scripts/expire-opportunities.ts`, and this report.
- Updated: `.env.example`, `package.json`, `server/src/app.ts`, `server/src/index.ts`, `server/src/auth.ts`, `server/src/modules/research/routes.ts`, `server/src/modules/opportunities/routes.ts`, `server/src/modules/cv-studio/routes.ts`, `server/src/modules/accounts/routes.ts`, and `server/test/integration.test.ts`.
- Database migrations: none. Existing migration files `0001`–`0019` were preserved; no schema changes were needed for the implemented fixes.

## Verification

| Check | Result |
| --- | --- |
| Baseline `npm run build` | Passed: frontend and backend typechecks plus Vite production build. |
| Baseline integration suite | Passed: 20 tests. |
| Final `npm run build` | Passed. Vite retains the existing 552 KB OrbitalAtlas chunk advisory. |
| Final integration suite | Passed: 20 tests, including the added security, read-only expiry, account export and PDF cases. |
| PostgreSQL version and migration inventory | Passed: PostgreSQL 17.6; all included migrations `0001`–`0019` applied. |
| `npm audit --audit-level=moderate` | Passed: 0 vulnerabilities. |
| Production Compose syntax | Passed with required example environment values supplied. The file intentionally fails closed when production secrets are missing. |
| CV PDF | Integration test generated and inspected a PDF signature and multiple pages. |
| Docker image build | Not completed. The Playwright base image was still transferring after 184 seconds (four layers at 58.7/107.8 MB, 39.9/118.2 MB, 15.7/327.8 MB and 29.4/274.5 MB); the download was stopped, so container startup remains unverified. |

The production Dockerfile pins the Playwright image to version 1.65.2 to match the installed Playwright package and Chromium build. The Compose configuration was validated, but the large base image pull prevented a completed Docker build and no production deployment was performed.

## Data ingestion and verification

The uploaded archive has no research-lead CSVs or `catalogue/research/phase2-tranche-001/` directory. No records were imported or published. The current admin CSV workflow continues to stage imported records as unverified and unpublished and requires administrator review before publication. The reported 90/90/45 coverage targets are not present in the uploaded source archive, so they remain unverified claims.

## Remaining work and limitations

- Saved searches do not yet support editing, sort preference persistence, or saving directly from every discovery page. Existing ownership checks and open/delete flows remain.
- Research Library still lacks duplicate URL prevention, tag/search filtering, pagination, and in-place editing for all record fields. URL safety is fixed.
- No currency endpoint exists in the provided ZIP, so its rate limiting, cache behavior, outbound request policy and BDT date discrepancy could not be implemented or assessed.
- No authoritative opportunity dataset was supplied. Published data quality and counts should be checked when a dataset or lead source is provided.
- No outbound email, push provider, saved-search alerts, password-reset delivery or email verification provider is configured.
- CV PDF rate limiting, concurrency saturation and missing-Chromium behavior are implemented but do not each have dedicated failure-path tests.
- CORS with a separate frontend origin and trusted proxy behavior need a production-like network test after the deployment topology is selected.
- Docker image build, browser visual tests and production startup against a clean database remain to be verified. Do not treat this release candidate as deployed.

## Deployment

See `README.md` for local setup, environment variables, and production Compose instructions. In brief: populate `.env` with strong database credentials and a database URL using the Compose hostname `db`, then run `docker compose -f compose.production.yaml up --build -d`. The container applies pending additive migrations before startup. Put TLS termination and backups in place before serving users. `TRUST_PROXY_HOPS` should equal the number of controlled proxies in front of Express; leave it at `0` for direct connections.

## Recommended next phase

1. Complete saved-search editing, sort persistence and discovery-page save actions.
2. Finish Research Library filtering, duplicate handling and pagination.
3. Obtain authoritative catalogue sources, validate every lead, and review/publish through the existing admin workflow.
4. Verify the production container and browser workflows against a clean PostgreSQL 17.6 environment.
5. Add a genuine email provider before activating verification, recovery, or notification delivery.
