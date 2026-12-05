# ProofPath AI

ProofPath AI is an evidence-led international education research workspace. Its catalogue only exposes records approved through the administrator review workflow. Copilot uses deterministic, published-record matching; outbound email and automatic alerts are not configured.

## Local development

Requirements: Node.js 22, npm, and Docker Compose.

1. Copy `.env.example` to `.env`. The example values are for local development only.
2. Start PostgreSQL 17.6 with `docker compose up -d db`.
3. Install dependencies with `npm ci`.
4. Apply database migrations with `npm run db:migrate`.
5. Start the API with `npm run server` and the frontend with `npm run dev` in separate terminals.
6. Open the Vite address printed in the terminal. The Vite development server proxies `/api` to `http://127.0.0.1:3001`.

The API binds to loopback in development. `npm run build` runs the frontend and backend typechecks and creates the production frontend bundle. `npm run test:server -- --reporter=dot` runs the PostgreSQL integration suite; set `DATABASE_URL` to an isolated test database first. The tests create and remove named fixtures. Never point them at a production database.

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
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Production Compose database initialization values. |
| `APP_PORT` | Host port for the production app container (default 8080). |

Password reset, email verification, notifications by email and push delivery require a real provider integration. They are not represented as active delivery features in this release. No real institution or scholarship catalogue records are included in the source archive.

## Data and release notes

Migrations are additive and stored in `server/db/migrations`. This release contains migrations `0001` through `0020`; do not rewrite applied migrations. The project Compose and CI configurations target PostgreSQL 17.6. Clean startup and concurrent migration runs were verified against a disposable PostgreSQL 17.6 instance.

Catalogue CSV imports validate required fields, URLs, country/currency formats and references, report row errors and likely duplicates, and stage records as unpublished and unverified. Administrators must review source evidence and explicitly publish each record. Never treat a lead or formatting example as verified data. CSV templates and the evidence checklist are in `catalogue/`. The research package `catalogue/research/phase2g-tranche-001/universities.csv` contains 30 Bangladesh public-university leads from UGC; they are unverified and are not published catalogue records. Review the Phase 2G source register before extending collection, and do not imply global coverage.

Saved searches support opportunities, scholarships, universities and programs. They retain category filters and sort order, can be edited, and remain private to the owning account. The Research Library accepts HTTP(S) source URLs and supports normalized per-account duplicate prevention, editing, tag/status filters and pagination. Account export includes these user-owned records.

The Phase 2F implementation report records the source reconciliation, test results, production-image build, clean database startup, CORS/CSRF checks and known unverified items.

Before release, configure backups, monitor database and container health, verify the production domain and TLS setup, and run the CI workflow against a disposable PostgreSQL database.
