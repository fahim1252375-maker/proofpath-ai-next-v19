# ProofPath AI

ProofPath AI is an evidence-led international education research workspace. Its catalogue only exposes records approved through the administrator review workflow. Copilot uses published-only grounded retrieval and deterministic matching; private in-app alerts are available, while email, push and calendar delivery are not configured.

## V23 execution status (2026-12-11)

V23 adds integrity-checked, administrator-only staging of the preserved 71-candidate research package into the private review queue. The full server suite passes 37 files / 163 tests on disposable PostgreSQL; typechecks, production build, migration rehearsals, and dependency audits pass. Browser QA and the final release report are recorded in [the V23 execution report](docs/V23_FINAL_EXECUTION_REPORT.md). The V23 branch is in [Draft PR #3](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/3), awaiting normal review and merge. Browser QA passed 410 route checks across six widths and 42 Axe scans with zero violations. Render remains on V22 and shared Neon was not modified; authenticated owner-admin staging and final deployed-commit packaging remain pending. See [research staging](docs/V23_RESEARCH_REVIEW_STAGING.md) and the [deployment guide](docs/V23_DEPLOYMENT_GUIDE.md).

## V22 execution status (2026-12-11)

V22 adds route-aware canonical and social metadata, corrects the CV Studio and Document Center guides and their workspace links, improves Escape and route-change behavior in both public navigation headers, fixes an accessible-name defect in workspace search, and defers the Three.js globe until its route is opened and the browser is idle. The public catalogue now exposes funding and applicant-country filters and category-specific sorting; country filtering requires current, permitted official inclusion evidence and warns that other eligibility conditions still apply. The latest 68-route browser matrix passes at 390, 768 and 1440 pixels, with 206 route checks, 10 interaction checks, and zero Axe violations across 21 representative scans. Client/server typechecks, the production build, 35 server test files / 155 tests, fresh and repeated migrations through 0035, rollback verification and the dependency audit passed. The 742 KB Three.js chunk remains a visible build advisory but is fetched on demand.

The result is **PARTIAL**, not a claim that the platform is complete: the public catalogue remains empty; 71 retained candidates still include 52 unresolved items and no approved or published records; the original 44-file archive is missing; and owner-only production, email and AI checks remain outstanding. V22 is on [`codex/v22-master-20261211`](docs/FINAL_MASTER_EXECUTION_REPORT.md) in [Draft PR #2](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/2) into the Render-connected branch. Render staging remains on V21 commit `e85334425c85cbc37fde4fb2a616682869bdba02`; V22 was not deployed and shared Neon was not modified. Final source archive: `release/proofpath-ai-v22-final-2026-12-11.zip`. See the [final execution report](docs/FINAL_MASTER_EXECUTION_REPORT.md), [validation matrix](docs/FINAL_VALIDATION_MATRIX.md), [research report](docs/FINAL_RESEARCH_REPORT.md), and [deployment guide](docs/V22_DEPLOYMENT_GUIDE.md).

## V21 execution status (2026-12-10)

The V21 pass adds a public, published-only catalogue experience for universities, programmes and scholarships, with cross-catalogue search, country/degree/subject filters, detail views, responsive navigation, metadata, and loading/error/empty states. It fixes the offline MCP catalogue loader and the data-lifecycle test's dependency on a missing PDF, adds deterministic blocked-status reporting for unavailable RAG evaluation labels, and makes new ingestion runs write to unique paths so preserved evidence is not overwritten. Production typechecks/build, server tests and the local browser matrix are recorded in the V21 report.

Research reconciliation confirmed that the 71-candidate preview and historical Slice 6.3 workbench are present, along with the historical Slice 6.19 run manifest. The original 44-file handoff ZIP and its checksum are absent. A separate reconstructed evidence ZIP is supplied with an explicit provenance note; it is not represented as the original archive. Candidates remain review-only: the public catalogue is intentionally empty until supported field evidence receives human review and approval. See [V21 source reconciliation](docs/V21_SOURCE_RECONCILIATION.md), [V21 execution report](docs/V21_FULL_EXECUTION_REPORT.md), and [V21 remaining limitations](docs/V21_REMAINING_LIMITATIONS.md).

## V20 execution status (historical, 2026-12-10)

The current V20 completion pass keeps the existing React/Vite frontend, Express API, PostgreSQL schema and authentication boundary intact. Local checks pass (client/server typechecks, production build, 23 focused test files / 100 tests, and deterministic research preview). The existing Singapore staging service is healthy at [proofpath-atlas-staging-onma.onrender.com](https://proofpath-atlas-staging-onma.onrender.com). The public catalogue intentionally contains no published records until the 71 retained research candidates receive field-level evidence and named human decisions; no sample records are used to fill the UI.

The V19/V20 evidence reports distinguish implemented, tested, deployed, blocked and not-run work. Authenticated browser QA requires an owner session; live OpenAI/OCR calls require approved provider credentials; catalogue import, approval and publication require a separate owner authorization for an exact SHA-256 manifest. See [the V20 completion report](docs/V20_FINAL_EXECUTION_REPORT.md) and [remaining limitations](docs/V20_REMAINING_LIMITATIONS.md).

## Local development

Requirements: Node.js 22, npm, and Docker Compose.

1. Copy `.env.example` to `.env`. The checked-in example matches the local `db` service in `compose.yaml` and is for local development only.
2. Start PostgreSQL 17.6 with `docker compose up -d db`.
3. Install dependencies with `npm ci`.
4. Apply database migrations with `npm run db:migrate`.
5. Start the API with `npm run server` and the frontend with `npm run dev` in separate terminals.
6. Open `http://127.0.0.1:4174/` (or the address printed by Vite). The Vite development server proxies `/api` to `http://127.0.0.1:3001`.
7. Confirm the API is running with `curl http://127.0.0.1:3001/api/health` before testing sign-up. A database-backed response confirms that the frontend can initialize its CSRF cookie and session flow.

The API binds to loopback in development. `npm run build` runs the frontend and backend typechecks, creates the production frontend bundle, compiles the Express/database runtime into `server-dist/`, and copies the SQL migrations into that runtime tree. The compiled production entrypoint is `npm run start:compiled`; migrations can be applied with `npm run db:migrate:compiled`. `npm run test:server -- --reporter=dot` runs the PostgreSQL integration suite; set `DATABASE_URL` to an isolated test database first and use `--testTimeout 30000` in constrained CI environments. Never point tests at a production database. The private intelligence workspace is available at `/app/intelligence` after sign-in. Read-only readiness is available at `GET /api/readiness`; use the CSRF-protected `POST /api/readiness/assess` endpoint when an assessment snapshot should be retained.

To expire published opportunities from a scheduler, run `npm run maintenance:expire-opportunities`. The public opportunity GET endpoints are read-only and already filter by deadline and expiration timestamp. Schedule the maintenance command from the deployment platform (for example, a daily job); it is not run by public traffic.

## Container deployment

The production image uses Node.js 22, contains the React bundle and Express API, and installs the Playwright Chromium headless shell used for CV PDF export. Express serves the SPA and API on one origin, so session cookies and the existing CSRF/Origin checks remain same-origin. Helmet supplies the API and app Content Security Policy headers. TLS termination should be provided by a trusted reverse proxy or load balancer.

1. Copy `.env.example` to `.env` and replace `POSTGRES_PASSWORD` and `DATABASE_URL` with strong credentials. URL-encode special characters in the database password. Do not commit `.env`.
2. Set `DATABASE_URL` to `postgres://<POSTGRES_USER>:<URL_ENCODED_PASSWORD>@db:5432/<POSTGRES_DB>`.
3. Keep `COOKIE_SECURE=true` in production. Set `TRUST_PROXY_HOPS` to the exact number of trusted proxies in front of Express (leave `0` when clients connect directly). Do not set it to an arbitrary value.
4. Start with `docker compose -f compose.production.yaml up --build -d`. The container applies pending additive migrations before starting the API. Migration startup uses a PostgreSQL advisory lock so app replicas serialize schema changes. The Postgres data volume persists across container recreation.
5. Check `http://localhost:${APP_PORT:-8080}/api/health` and configure TLS and backups before admitting users.

The production Compose file does not publish the database port. For a separately hosted browser frontend, keep the API behind TLS and set `CORS_ORIGINS` to a comma-separated list of exact allowed origins. The allowlist does not accept `*`; preserve CSRF tokens and same-origin `Origin` validation. Set trusted proxy hops only for infrastructure you control.

## Phase 2G release notes

The Phase 2G source verification, data-source register, data-quality report, security report, test report and implementation report document the verified starting point, research boundaries and release checks. The administrator catalogue dashboard now displays live counts for review/rejection, possible duplicate import rows, past deadlines, country/source coverage and last field/source verification. No catalogue lead has been published.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production`; production enables secure session cookies by default. |
| `HOST`, `PORT` | API bind address and port. Development defaults to `127.0.0.1`; production defaults to `0.0.0.0`. |
| `DATABASE_URL` | PostgreSQL connection string. Use the `db` service hostname inside production Compose. |
| `SESSION_TTL_HOURS` | Session lifetime in hours (default 168). |
| `COOKIE_SECURE` | Explicit secure-cookie override; set `true` behind HTTPS in production. |
| `TRUST_PROXY_HOPS` | Number of trusted reverse proxy hops (integer 0–5; default 0). |
| `CORS_ORIGINS` | Optional comma-separated exact origins for a separately hosted frontend. Empty for the bundled same-origin app. |
| `VITE_PUBLIC_CONTACT_EMAIL` | Optional contact address included in the public frontend build. Use only an address intended to be public. |
| `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` | Server-side Responses provider settings. Set `AI_PROVIDER=openai` only with an approved model and secret key; never expose the key to the browser. `OPENAI_MODEL`/`OPENAI_API_KEY` are accepted deployment-secret aliases when the `AI_*` value is absent. |
| `AI_BASE_URL`, `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`, `AI_MAX_RETRIES` | OpenAI adapter endpoint and bounded timeout/output/retry controls. |
| `COPILOT_REQUESTS_PER_MINUTE` | Per-user Copilot request limit (default 10/minute). |
| `AI_INPUT_COST_PER_1K_USD`, `AI_OUTPUT_COST_PER_1K_USD` | Optional pricing inputs used only for aggregate usage estimates; `0` disables cost estimation. |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Production Compose database initialization values. |
| `APP_PORT` | Host port for the production app container (default 8080). |
| `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM` | Optional server-side transactional email boundary. Set `EMAIL_PROVIDER=resend` with a verified sender for deployment delivery, or `EMAIL_PROVIDER=mailpit` with `EMAIL_BASE_URL=http://127.0.0.1:8025` for local-only testing. No delivery occurs while unconfigured. `RESEND_API_KEY` is an alias for secret managers that use the provider name. |

Password reset, email verification, notifications by email and push delivery require a real provider integration. They are not represented as active delivery features in this release. No real institution or scholarship catalogue records are included in the source archive.

## Data and release notes

Migrations are additive and stored in `server/db/migrations`. This checkout contains migrations `0001` through `0035`; do not rewrite applied migrations. The project Compose and CI configurations target PostgreSQL 17.6. Clean startup, repeat idempotency and the upgrade path through `0035` were verified against disposable PostgreSQL environments; the shared local database remains separate and must not be used for rehearsal tests.

Catalogue CSV imports validate required fields, URLs, country/currency formats and references, report row errors and likely duplicates, and stage records as unpublished and unverified. Administrators must review source evidence and explicitly publish each record. Never treat a lead or formatting example as verified data. CSV templates and the evidence checklist are in `catalogue/`. The research package `catalogue/research/phase2g-tranche-001/universities.csv` contains 30 Bangladesh public-university leads from UGC; they are unverified and are not published catalogue records. Review the Phase 2G source register before extending collection, and do not imply global coverage.

Saved searches support opportunities, scholarships, universities and programs. They retain category filters and sort order, can be edited, and remain private to the owning account. The Research Library accepts HTTP(S) source URLs and supports normalized per-account duplicate prevention, editing, tag/status filters and pagination. Account export includes these user-owned records.

The Phase 2F implementation report records the source reconciliation, test results, production-image build, clean database startup, CORS/CSRF checks and known unverified items.

Before release, configure backups, monitor database and container health, verify the production domain and TLS setup, and run the CI workflow against a disposable PostgreSQL database.
