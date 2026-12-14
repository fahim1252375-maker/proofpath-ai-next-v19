# ProofPath AI

**Evidence-led international education research and application planning.**

ProofPath AI helps students organize university, programme, scholarship and application research in one workspace. Catalogue records shown publicly pass an administrator review and publication workflow. Research leads remain private until their evidence is reviewed.

<p align="center">
  <img src="docs/evidence/v29/home-desktop-1440.png" alt="ProofPath AI homepage on a desktop viewport" width="820">
</p>

> **Project status:** Product source and local checks are available. A populated public catalogue, live AI and email providers, agency or institution tenancy, paid subscriptions, and production deployment are not verified by this repository snapshot. Read the [latest completion report](docs/V29_COMPLETION_REPORT.md) before evaluating readiness.

## Contents

- [Product overview](#product-overview)
- [Feature status](#feature-status)
- [Architecture](#architecture)
- [Technology](#technology)
- [Repository map](#repository-map)
- [Prerequisites](#prerequisites)
- [Run locally](#run-locally)
- [Configuration](#configuration)
- [Database and migrations](#database-and-migrations)
- [Development and verification](#development-and-verification)
- [API and integrations](#api-and-integrations)
- [Deployment](#deployment)
- [Security and privacy](#security-and-privacy)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [Roadmap and known limits](#roadmap-and-known-limits)
- [License and contact](#license-and-contact)

## Product overview

International study planning spans institution discovery, programme requirements, scholarships, deadlines and application preparation. ProofPath brings those tasks together and keeps a link to source evidence alongside catalogue information. It is a planning tool; it does not make admission, funding or visa decisions.

The repository contains a React student application, an Express API and a PostgreSQL data layer. The source includes authentication, student planning workflows, an administrator research-review process, a published-only catalogue boundary and grounded AI/MCP interfaces. The presence of an adapter or feature in source does not establish that a provider account is configured or live.

Product screenshots below are genuine local QA artifacts from the V29 source. They show the interface only; they do not imply live catalogue data or production operation.

| Desktop · 1440 px | Mobile · 390 px |
| --- | --- |
| ![ProofPath AI homepage at 1440 pixels](docs/evidence/v29/home-desktop-1440.png) | ![ProofPath AI homepage at 390 pixels](docs/evidence/v29/home-mobile-390.png) |

## Feature status

Status describes implementation in the reviewed source. It is not a production-readiness certification.

| Capability | Source status | Important limit |
| --- | --- | --- |
| Student account and profile | Implemented | Live email verification depends on server email configuration. |
| University, programme and scholarship catalogue | Implemented with review/publication gates | The reviewed release report records an empty published catalogue. Research leads are not verified catalogue records. |
| Saved searches, comparison and scholarship matching | Implemented | Results depend on available published catalogue data and the student's saved information. |
| Applications, tasks, deadlines and documents | Implemented | Students must verify current requirements with linked official sources. |
| 16-stage Student Pathfinder | Implemented and persisted | User outcomes are not guaranteed. |
| AI Copilot and PostgreSQL full-text retrieval | Adapter and grounded-retrieval paths implemented | Live provider access, quota and end-to-end production operation are unverified. |
| MCP catalogue tools | Read-only published-catalogue tools implemented | Private research-review records are outside the student-facing catalogue boundary; external client operation is unverified. |
| Administrator research review and publication | Review/import/publication workflow implemented | Human evidence review is required; no candidate is automatically approved or published. |
| CRM and Free Student plan | Foundations implemented | Paid entitlements, checkout and billing lifecycle are not active. |
| Agency and institution workspaces | Planned on this canonical branch | No tenant membership model or cross-tenant isolation is included in the merged V29 baseline. |
| Live email, staging and production | Not verified | See the [service readiness report](docs/V28_SERVICE_READINESS.md) and [deployment guide](docs/ULTIMATE_DEPLOYMENT_GUIDE.md). |

**Supported use case today:** an individual student can research the available catalogue, save and compare opportunities, track planning stages and organize applications and documents. Agency and institution pages describe intended audiences; multi-user organization management is not implemented on this branch.

## Architecture

```mermaid
flowchart LR
  Student[Student or administrator browser] -->|HTTPS / same-origin API| Web[React 19 + Vite client]
  Web -->|JSON; session cookie and CSRF checks| API[Express 5 API]
  API --> Auth[Authentication, authorization and rate limits]
  Auth --> DB[(PostgreSQL 17)]
  API --> Catalog[Published catalogue and private review workflows]
  API --> RAG[PostgreSQL full-text retrieval]
  RAG --> DB
  API --> MCP[Read-only catalogue MCP tools]
  API -. optional, server-side configuration .-> AI[Cloudflare Workers AI / OpenAI adapters]
  API -. optional, server-side configuration .-> Search[Tavily discovery adapter]
  API -. optional, server-side configuration .-> Email[Transactional email adapter]
```

The optional provider connections are configuration-dependent. No provider is considered live merely because a setting exists. Uploaded documents and private research records are protected by account/admin authorization paths; review the [security and QA report](docs/V28_SECURITY_AND_QA.md) before adapting those boundaries.

## Technology

- React 19, TypeScript, React Router, Vite 8 and Tailwind CSS 4.
- Express 5, TypeScript, Zod validation and PostgreSQL via `pg` and Drizzle.
- PostgreSQL full-text search; Three.js is used for selected atlas visuals.
- Vitest and Supertest for server tests; Playwright and axe-core are available for browser QA.
- Docker Compose for local PostgreSQL and container deployment.

Versions and scripts are defined in [`package.json`](package.json), [`package-lock.json`](package-lock.json), [`Dockerfile`](Dockerfile) and [CI](.github/workflows/ci.yml).

## Repository map

```text
src/                         React client, routes, components and styles
server/src/                  Express app, authentication and feature modules
server/db/migrations/        Ordered PostgreSQL migrations
server/test/                 Server integration and unit tests
catalogue/                   Import schemas, review guidance and research artifacts
docs/                        Architecture, operations, release and QA records
docs/evidence/               Versioned screenshots and verification artifacts
.github/workflows/ci.yml     PostgreSQL-backed build, test and audit workflow
compose.yaml                 Local PostgreSQL service
compose.production.yaml      Reference single-origin container deployment
```

## Prerequisites

- Node.js 22 (the CI workflow and container image use Node 22).
- npm (use the checked-in lockfile with `npm ci`).
- Docker Compose and a local PostgreSQL service for the database-backed app and tests.
- Git for working from a branch.

## Run locally

1. Copy the checked-in example and start PostgreSQL:

   ```sh
   cp .env.example .env
   docker compose up -d db
   ```

   The example uses `proofpath_local` credentials and publishes PostgreSQL only on `127.0.0.1:55439`. These values are for local development, not production.

2. Install dependencies and apply migrations to the local development database:

   ```sh
   npm ci
   npm run db:migrate
   ```

3. Start the API and Vite client in separate terminals:

   ```sh
   npm run server
   ```

   ```sh
   npm run dev
   ```

4. Open [http://127.0.0.1:4174](http://127.0.0.1:4174). Vite proxies `/api` to `http://127.0.0.1:3001`. The API health endpoint is `http://127.0.0.1:3001/api/health`.

The local account registration and student workflows require a reachable PostgreSQL database. To create a local administrator, see the guarded [`admin:bootstrap:owner` script](package.json) and its required confirmation settings in `server/src/admin-bootstrap.ts`; do not enable bootstrap in a public environment.

## Configuration

Copy [`.env.example`](.env.example) to `.env`; keep actual secrets out of Git. Settings are read server-side unless prefixed `VITE_`, which is bundled into client code and must never contain a secret.

| Setting group | Variables | Notes |
| --- | --- | --- |
| Database and app | `DATABASE_URL`, `NODE_ENV`, `HOST`, `PORT`, `PUBLIC_APP_URL` | PostgreSQL connection and server origin/bind configuration. |
| Sessions and browser security | `SESSION_TTL_HOURS`, `AUTH_TOKEN_TTL_MINUTES`, `COOKIE_SECURE`, `TRUST_PROXY_HOPS`, `CORS_ORIGINS` | Configure secure cookies and trusted proxies to match the hosting topology. CORS entries must be exact origins. |
| AI | `AI_PROVIDER`, `AI_MODEL`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `AI_API_KEY`, `OPENAI_MODEL`, `OPENAI_API_KEY`, `AI_BASE_URL` | Server-side only. Optional local development supports an already-installed Ollama model via fixed loopback; see [AI architecture](docs/LIVE_AI_ARCHITECTURE.md). Provider account, quota and live invocation require separate verification. |
| AI limits | `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`, `AI_MAX_RETRIES`, `COPILOT_REQUESTS_PER_MINUTE`, `MCP_REQUESTS_PER_MINUTE`, `AI_INPUT_COST_PER_1K_USD`, `AI_OUTPUT_COST_PER_1K_USD` | Limits and optional estimates; cost estimates are not billing data. |
| Discovery | `UNIVERSITY_DISCOVERY_ENABLED`, `TAVILY_API_KEY` | Discovery is off by default and returns unverified leads, not approved catalogue records. |
| Email | `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `BREVO_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_BASE_URL`, `EMAIL_TIMEOUT_MS` | Optional server-side delivery. A configured key is not proof of a verified domain or successful delivery. |
| Other | `REVIEW_DECISION_LEDGER_ENABLED`, `RESEARCH_CANDIDATE_PREVIEW_STUDENT_EMAILS`, `OCR_API_KEY`, `VITE_PUBLIC_CONTACT_EMAIL`, `VITE_API_BASE_URL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `APP_PORT` | Enable only for the reviewed deployment scenario; `VITE_` values are public. Compose variables are documented in the compose files. |

The `.env.example` is the canonical local template. Optional scripts may require additional one-time settings; inspect the relevant source and deployment checklist before configuring them.

## Database and migrations

Migrations are ordered SQL files in [`server/db/migrations/`](server/db/migrations/). The V29 baseline contains migrations through `0037_commercial_crm_pilot_foundations.sql`. The runner records applied filenames in `schema_migrations` and serializes runs with a PostgreSQL advisory lock.

```sh
npm run db:migrate
```

Run migration rehearsals and automated tests against a disposable local database. Never point test commands at production or shared staging. The production container entrypoint applies pending migrations before starting the API; review the migration diff and obtain the required deployment/database approval before using that path. See the [staging deployment and rollback guide](docs/ULTIMATE_DEPLOYMENT_GUIDE.md).

## Development and verification

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite on `127.0.0.1:4174`. |
| `npm run server` | Start the Express API in watch mode on `127.0.0.1:3001`. |
| `npm run typecheck` | Type-check the client. |
| `npm run typecheck:server` | Type-check server code and tests. |
| `npm run build` | Run both typechecks and build the client and compiled server. |
| `npm run test:server -- --reporter=dot` | Run server tests; set `DATABASE_URL` to a disposable PostgreSQL database. |
| `npm run test:browser:ultimate` | Run the local Playwright/axe audit; see script prerequisites in `scripts/ultimate-completion-browser-audit.mjs`. |
| `npm audit --omit=dev --audit-level=moderate` | Audit production dependencies. |
| `npm run db:migrate` | Apply pending migrations to the configured database. |

CI is defined in [`.github/workflows/ci.yml`](.github/workflows/ci.yml). It provisions disposable PostgreSQL, installs dependencies, applies migrations twice, runs the production build and server suite, and audits all and production dependencies. The [secret scan](.github/workflows/secret-scan.yml) scans full Git history with Gitleaks, and [Dependabot](.github/dependabot.yml) checks npm and Actions dependencies weekly. See the [GitHub security and CI guide](docs/GITHUB_SECURITY.md) for policy and release verification. These files describe configured checks, not the status of a GitHub Actions run.

## API and integrations

There is no generated OpenAPI specification in this repository. The Express route mounts and module paths are summarized in the [API overview](docs/API_OVERVIEW.md); the versioned [route inventory](docs/V28_ROUTE_INVENTORY.md) provides additional historical detail.

Useful local endpoints:

- `GET /api/health` — database-backed liveness check.
- `GET /api/health/readiness` — database and configuration readiness summary.
- `GET /api/auth/csrf` — initialize a CSRF token for browser requests.
- `GET /api/education/universities`, `/api/education/programs`, `/api/scholarships` — public catalogue reads, which expose published records only.

The API uses session cookies and CSRF checks on state-changing browser requests. Provider adapters and optional external APIs are server-side. No production AI, email, discovery or payment availability is implied.

## Deployment

The repository includes a Docker image and [`compose.production.yaml`](compose.production.yaml). The compose file is a deployment template, not evidence of a live service. It starts PostgreSQL and the app on one origin; the app container runs pending migrations at startup. Configure TLS, secure secrets, backups, monitoring and an owner-approved migration/rollback plan before accepting users.

Read the [deployment guide](docs/ULTIMATE_DEPLOYMENT_GUIDE.md), [V28 release guide](docs/V28_RELEASE_GUIDE.md), and [service readiness report](docs/V28_SERVICE_READINESS.md). No deployment target or production state is asserted here.

## Security and privacy

- Never commit `.env`, provider keys, database credentials, production data or private student documents.
- Use a disposable database for tests and migration rehearsals.
- Keep AI, email and discovery credentials on the server; do not put secrets in `VITE_` variables.
- Do not send sensitive student documents to third-party providers without appropriate consent and authorization.
- Treat research leads as unverified until an administrator reviews source evidence and separately approves import/publication.
- Configure HTTPS, `COOKIE_SECURE=true`, exact `CORS_ORIGINS` and the correct `TRUST_PROXY_HOPS` in deployments.
- Review [`SECURITY.md`](SECURITY.md) for vulnerability reporting guidance and the [GitHub security and CI guide](docs/GITHUB_SECURITY.md) for dependency and secret-scanning practices.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| API cannot connect to PostgreSQL | Confirm `docker compose ps`, the `db` health check, `DATABASE_URL`, and local port `55439`. |
| Vite loads but API calls fail | Start `npm run server`; check port `3001` and `PROOFPATH_API_PROXY` if using a non-default API host. |
| `npm run db:migrate` fails | Verify the database exists, `DATABASE_URL` points to the intended local database, and PostgreSQL is healthy. Do not “fix” this by pointing at shared production data. |
| Browser sign-in/CSRF fails | Use the same site origin for Vite/API, allow cookies, and check `COOKIE_SECURE`, `CORS_ORIGINS` and proxy configuration. |
| No catalogue results appear | Published catalogue records may not exist. Research candidates and discovery leads are intentionally not public catalogue data. |
| AI or email is unavailable | Check the administrator readiness view and server configuration. A present environment variable does not verify account, quota, domain or delivery. |

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a change. Keep migrations additive, preserve historical research and release artifacts, and describe what was locally verified. Do not publish or modify shared data as part of a code change.

## Roadmap and known limits

The near-term priorities are official-source review of private research candidates, populated-catalogue verification, complete local/browser role QA, accessible responsive workflows, live-provider checks under owner control, staging validation and commercial tenant/payment foundations. See the [product roadmap](docs/investor/PRODUCT_ROADMAP.md) and [current completion matrix](docs/ULTIMATE_COMPLETION_MATRIX.md) for detailed status. Roadmap items are plans, not implemented features.

The current reviewed source has no organization membership/tenant isolation, no live paid checkout, no verified live provider calls and no confirmed production deployment. The public catalogue may remain empty until review and publication gates are completed.

## License and contact

No `LICENSE` file is present in this repository. No open-source reuse license is granted by this README; obtain permission from the repository owner before redistributing or reusing the code.

The app includes a `/contact` form for messages to the ProofPath team. It stores enquiries for administrator review; delivery or response time is not guaranteed. No public support email address is configured in the reviewed source.
