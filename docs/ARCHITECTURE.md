# ProofPath AI Architecture

**Release checkpoint:** 2026-12-18. This document describes the source in the final release branch and separates local implementation from hosted configuration.

## Product boundaries

ProofPath is an international student planning application under development. It does not grant admission, determine eligibility, certify institutions or make visa decisions. Student-entered opportunities are private and unverified. Catalogue candidates stay private until official evidence is reviewed and an administrator uses the protected import and publication workflow.

## Runtime

```mermaid
flowchart LR
  Browser[React 19 / Vite client] -->|same-origin HTTPS, session and CSRF| API[Express 5 API]
  API --> Auth[Authentication, role and ownership checks]
  Auth --> DB[(PostgreSQL 17)]
  API --> Student[Student profile, pathways, opportunities, apps and tasks]
  API --> Org[Agency and institution workspaces]
  API --> Admin[Review, account lifecycle and audit]
  API --> Docs[Private document service]
  API --> RAG[Published-record lexical retrieval]
  RAG --> DB
  API --> MCP[Read-only catalogue tools]
  API -. local developer process only .-> Ollama[127.0.0.1:11434]
  API -. optional server-side configuration .-> Hosted[OpenAI Responses / Cloudflare Workers AI]
```

- **Client:** React 19, TypeScript, React Router, Vite and Tailwind CSS. Large/interactive Atlas features use lazy routes and chunks.
- **API:** Express 5, Zod validation, session cookies, CSRF/origin checks, Helmet, role/ownership checks and rate limits.
- **Persistence:** PostgreSQL via `pg` and SQL migrations. The codebase has Drizzle in its dependency set; migrations are the schema source of truth.
- **Verification:** Vitest, Supertest, Playwright and axe-core. Browser smoke scripts are synthetic/local and require a loopback-only disposable database.

## Modules and ownership

Student data is keyed to the authenticated user. Pathway milestones, application tasks, saved opportunities and comparisons use account-scoped foreign keys. Agency/institution workspaces use memberships, assignments and explicit student consent scopes. Admin APIs require administrator authorization; account suspension revokes sessions, and protected administrator changes are recorded in the audit history.

The document vault uses private storage abstractions and per-owner access checks. OCR is a consent-gated, human-reviewed extraction workflow; text is not treated as confirmed until the student reviews it. A production malware-scanning service or third-party storage configuration must be separately verified.

Public catalogue APIs return published university, programme and scholarship records only. Research batches, reviewer notes, unpublished candidates and private student entries are outside that surface.

## Database lifecycle

Migration files are lexicographically ordered from 0001 through 0075 in the release source. `runMigrations` obtains a PostgreSQL advisory lock and wraps each SQL file plus its `schema_migrations` ledger row in one transaction. Render staging currently runs the compiled migration runner as part of service startup.

At the pre-release verification point, Neon project `proofpath-ai-v19-staging`, branch `v19-staging`, database `proofpath_ai_v19` had applied through migration 0069. Migrations 0070–0075 are pending there. They add profile fields, pathways, application relationships, private opportunities, command-center events and account status. They do not drop catalogue or research records. The SQL must still be rehearsed on a disposable PostgreSQL instance before release.

## AI, RAG and MCP

The AI adapter is server-side. Local Ollama uses a fixed loopback URL and never accepts an arbitrary base URL. Preferred local model: `qwen3.5:4b`; missing-model fallback: `qwen3:4b`. Hosted OpenAI Responses and Cloudflare Workers AI adapters are optional and require server-side configuration. The staging readiness endpoint currently reports AI provider `none` and live invocation disabled.

Retrieval is PostgreSQL lexical/full-text retrieval over eligible published catalogue rows and recorded evidence. There is no configured vector database or embedding index. The application validates output and citations, restricts sensitive context, and abstains when evidence is missing. AI is not a reviewer and cannot approve or publish.

Five read-only catalogue tools are available: `search_universities`, `get_university_details`, `search_programmes`, `compare_programmes` and `search_scholarships`. The local custom MCP server uses stdio; the app also exposes an authenticated catalogue router. A hosted remote MCP endpoint is not configured.

## Staging and production boundary

The staging service is a Render web service linked to the integration branch. Staging health and readiness are checked separately from local tests; public catalogue APIs can correctly return empty results. Staging does not make this release production-ready. Production configuration, database and deployment are outside this release.

See [local setup](LOCAL_SETUP.md), [migration runbook](MIGRATION_RUNBOOK.md), [deployment and rollback](DEPLOYMENT_AND_ROLLBACK.md), and the [AI usage report](AI_USAGE_REPORT.md).
