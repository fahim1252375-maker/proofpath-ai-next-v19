# ProofPath AI

**Evidence-led international education research and application planning.**

ProofPath AI helps students organize university, programme, scholarship and application research in one workspace. University, Academic Programmes, Scholarships and Opportunities include separate Source-Listed Discovery views alongside the evidence-reviewed catalogue. Source-listed identities retain unverified labels; private research leads and reviewer notes remain private.

<p align="center">
  <img src="docs/evidence/v29/home-desktop-1440.png" alt="ProofPath AI homepage on a desktop viewport" width="820">
</p>

> **Project status:** ProofPath is under active development. Staging currently publishes 68 universities, 157 academic programmes and 48 scholarships/awards (273 total) in the separate Source-Listed Discovery index. Each result is labelled “Source-listed” and “Not independently verified”; these records remain outside the Verified Catalogue and Copilot evidence. The Verified Catalogue APIs currently return zero records. Local Ollama has been exercised on a developer machine; staging AI is unconfigured. The live [`/docs`](https://proofpath-atlas-staging-onma.onrender.com/docs) page reads current discovery counts from the API. See the [release report](docs/FINAL_RELEASE_REPORT.md).

## Contents

- [Product overview](#product-overview)
- [Feature status](#feature-status)
- [Architecture](#architecture)
- [Technology](#technology)
- [Repository map](#repository-map)
- [Prerequisites](#prerequisites)
- [Run locally](#run-locally)
- [Detailed local setup](docs/LOCAL_SETUP.md)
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
| University, programme and scholarship catalogue | Implemented with review/publication gates | Verified Catalogue APIs return 0 universities, 0 programmes and 0 scholarships on staging. Research leads are not verified catalogue records. |
| Source-Listed Discovery | Published as a separate staging discovery index and integrated into student discovery pages | Live staging API returns 68 universities, 157 programmes and 48 scholarships/awards (273 total); results retain “Source-listed” status and a separate unverified explanation. Search, supported filters, details and source links operate in the separate view. It does not enter the Verified Catalogue or Copilot evidence. |
| Saved searches, comparison and scholarship matching | Implemented | Results depend on available published catalogue data and the student's saved information. |
| Applications, tasks, deadlines and documents | Implemented | Students must verify current requirements with linked official sources. |
| Study pathways and Student Command Center | Implemented and persisted | Progress reflects saved milestones and tasks; outcomes are not guaranteed. |
| Personal Opportunity Library | Implemented | Student-entered records are private and explicitly unverified. |
| Agency CRM and institution workspaces | Implemented foundations | Live tenant operation and external message delivery have not been verified for this release. |
| AI Copilot and PostgreSQL retrieval | Grounded provider adapters and published-record retrieval implemented | Local Ollama is available only where the app can reach developer loopback. Staging AI is unconfigured. |
| MCP catalogue tools | Five read-only published-catalogue tools implemented | Local stdio and authenticated application transports exist; no remote public MCP deployment is claimed. |
| Administrator research review and publication | Review/import/publication workflow implemented | Human evidence review is required; no candidate is automatically approved or published. |
| Account administration and audit | Account suspension/role controls and audit UI implemented | Full administrator browser QA is not part of every local check. |
| Commercial plans | Free plan and entitlement foundations implemented | Staging checkout is disabled; proposed plans have no confirmed pricing or paid customers. |
| Staging service | Render staging is verified | Production is not part of this release scope. See the [deployment runbook](docs/DEPLOYMENT_AND_ROLLBACK.md). |

**Supported use case today:** a student can browse source-listed identities directly from the University, Academic Programmes, Scholarship and Opportunities pages; open details and source references; and save an option to their private opportunity library for comparison and planning. They can also manage pathways, applications, documents and tasks. Source-listed identities are not independently verified. Every Verified Catalogue record still requires evidence review and the protected publication workflow.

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
  API -. local only .-> Ollama[Ollama loopback model]
  API -. optional, server-side configuration .-> AI[Cloudflare Workers AI / OpenAI adapters]
  API -. optional, server-side configuration .-> Search[Tavily discovery adapter]
  API -. optional, server-side configuration .-> Email[Transactional email adapter]
```

Provider availability is deployment-specific. At the current staging check, AI is unconfigured and the email readiness endpoint reports Resend configured without proving delivery. Local Ollama is never exposed to Render. Uploaded documents and private research records remain behind account/admin authorization paths; see [security and privacy](docs/SECURITY_AND_PRIVACY.md).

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

The local account registration and student workflows require a reachable PostgreSQL database. To create a local administrator, see the guarded [`admin:bootstrap:owner` script](package.json) and its required confirmation settings in `server/src/admin-bootstrap.ts`; do not enable bootstrap in a public environment. For optional loopback-only inference, see [AI usage and local Ollama setup](docs/AI_USAGE_REPORT.md).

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

The `.env.example` is the canonical local template. The local Ollama setting is opt-in; the default `AI_PROVIDER=none` keeps inference disabled. Never put provider or database secrets in a `VITE_` variable.

## Database and migrations

Migrations are ordered SQL files in [`server/db/migrations/`](server/db/migrations/). This release branch contains migrations 0001–0075. The runner records applied filenames in `schema_migrations`, serializes runs with a PostgreSQL advisory lock and commits each migration with its ledger row in one transaction.

```sh
npm run db:migrate
```

Run migration rehearsals and automated tests against a disposable local database. Never point test commands at production or shared staging. The Render staging start command applies pending migrations before starting the API. See the [migration and recovery runbook](docs/MIGRATION_RUNBOOK.md) before any remote release.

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

The API uses session cookies and CSRF checks on state-changing browser requests. Provider adapters and optional external APIs are server-side. Staging readiness currently reports hosted AI unconfigured; checkout is disabled. See the [live readiness endpoint](https://proofpath-atlas-staging-onma.onrender.com/api/health/readiness).

## Deployment

The repository includes a Docker image and [`compose.production.yaml`](compose.production.yaml). The Render staging service is a live Git-linked web service with automatic deploys disabled; its start command applies pending migrations before API startup. This does not establish production readiness. Configure and verify backup/recovery, secure secrets, monitoring and owner-approved release practices before any production use.

Read the [deployment runbook](docs/DEPLOYMENT_AND_ROLLBACK.md), [migration runbook](docs/MIGRATION_RUNBOOK.md), and [final release report](docs/FINAL_RELEASE_REPORT.md). Production is strictly outside this staging release.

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
| No Verified Catalogue results appear | The Verified Catalogue may not yet have approved records. Browse the separate Source-Listed Discovery index for unverified, source-listed identities; research candidates and reviewer notes remain private. |
| AI or email is unavailable | Check the administrator readiness view and server configuration. A present environment variable does not verify account, quota, domain or delivery. |

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a change. Keep migrations additive, preserve historical research and release artifacts, and describe what was locally verified. Do not publish or modify shared data as part of a code change.

## Roadmap and known limits

The remaining release limits are source review and human approval for catalogue candidates, full browser QA across every route/role, external provider delivery checks, payment configuration and production operational review. See the [hackathon submission](docs/HACKATHON_SUBMISSION.md) and [final release report](docs/FINAL_RELEASE_REPORT.md). Roadmap items are plans, not implemented features.

The Verified Catalogue on staging currently returns zero universities, programmes and scholarships. The separate Source-Listed Discovery index returns 68 universities, 157 programmes and 48 scholarships/awards; these 273 identities are explicitly not independently verified and are excluded from verified eligibility evidence. Organization workspace foundations exist, but this repository does not claim validated customers or active subscriptions. Paid checkout is disabled and hosted AI is unconfigured on staging. Private candidate research remains behind review and publication gates.

## License and contact

No `LICENSE` file is present in this repository. No open-source reuse license is granted by this README; obtain permission from the repository owner before redistributing or reusing the code.

The app includes a `/contact` form for messages to the ProofPath team. It stores enquiries for administrator review; delivery or response time is not guaranteed. No public support email address is configured in the reviewed source.
