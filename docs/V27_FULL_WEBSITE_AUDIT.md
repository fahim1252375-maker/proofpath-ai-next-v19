# ProofPath AI V27 — full website and source audit

**Audit date:** 12 December 2026 (Asia/Dhaka)
**Repository:** `fahim1252375-maker/proofpath-ai-next-v19`
**Feature branch:** `codex/live-university-intelligence-20261212`
**Audit base:** `c667a4319a7d4544f2d14b49b464d3241ee48388` (merged PR #8)
**Scope:** source, local test database, GitHub branch state, local synthetic-account browser QA, and read-only Render/Neon/Resend/Figma/Framer inspection. No shared database writes, publication, email sends, or deployment were performed.

## Source of truth and protected artifacts

The checked out V27 feature branch is based on the current GitHub target at `c667a43`. PR #8 is merged; no other open PR was present. The source tree contains the React 19/Vite/TypeScript app, Express 5/PostgreSQL/Drizzle API, 37 ordered SQL migrations, 43 server test files before this V27 change, and prior V19–V26 research, governance and release reports.

The working tree also contained two pre-existing untracked paths: `.codex/` and `artifacts/ultimate-completion/`. Both were preserved without reading local MCP configuration values, deleting files, or including either path in this change.

## Frontend route matrix

| Area | Routes and behavior | Access boundary |
| --- | --- | --- |
| Public | `/`, `/about`, `/search`, `/universities`, `/universities/:id`, `/programs`, `/programs/:id`, `/scholarships`, `/scholarships/:id`, `/contact`, `/product`, `/how-it-works`, `/for-students`, `/for-universities`, `/for-consultants`, `/pricing`, `/trust`, `/faq`, `/ai-architecture`, `/book-demo`, `/features/:slug`, `/privacy`, `/terms`, `/data-retention`, `/resources`, `/docs`, `/docs/data`, `/docs/ai`, `/docs/mcp` | Public layouts; public directories return published catalogue records only. |
| Authentication | `/login`, `/register`, `/onboarding`, `/forgot-password`, `/reset-password`, `/verify-email` | Account/session flows; write actions use CSRF protection. |
| Student workspace | `/app`, opportunities and details, universities and details, programs and details, scholarships and details, candidate preview, compare, atlas, scholarship matches, roadmap, Copilot, applications, deadlines, tests, budget, research library, saved searches, CV Studio, documents, writing, readiness, Pathfinder, intelligence, profile, settings and help | Authenticated session; student work is account-scoped. |
| Administrator workspace | `/app/admin`, `/app/admin/contact`, `/app/admin/commercial`, `/app/admin/analytics`, `/app/admin/catalog`, `/app/admin/requirements`, `/app/admin/catalogue-ops`, `/app/admin/catalogue-review`, `/app/admin/completion`, `/app/admin/research-review`, `/app/admin/scholarships` | UI role checks are backed by server `requireAdmin` on privileged API routes. |
| Development preview | `/dev/preview/completion` | Development build only. |

The source contained two React routes for `/about`. The duplicate business-page route was removed; the existing evidence-focused public page remains the single canonical route. `/app/discover-universities` is added as a separate authenticated workspace page.

## Server route and persistence map

Express mounts authenticated API modules for authentication, profiles, account settings, opportunities, applications, tasks, notifications, Copilot, MCP, compare, currencies, intelligence, discovery, contact, commercial plans, education, scholarships, test plans, budgets, research, Pathfinder, CVs, documents, writing and readiness. Administrator routers cover requirements, catalogue operations, review ledger, data lifecycle, publication gates, completion, research review, contact/CRM, education, scholarships, Copilot and intelligence.

Auth/session routes use the existing HTTP-only session cookie, CSRF cookie/header pair, and role middleware. Private catalogue-review operations remain in the existing append-only ledger and transactional publication workflow. Student-facing discovery does not access or expose reviewer rows.

PostgreSQL currently uses full-text catalogue retrieval; `pgvector` is not installed or required. The project already contains SSRF-aware allowlisted official-source acquisition, JSON/CSV ingestion formats, private ingestion staging, provenance/quality checks, source-freshness records, published-only MCP tools and deterministic eligibility/matching logic.

## Implemented in V27 source

- **University discovery:** a student page uses the saved Pathfinder subject/destinations when available and lets the student set up to three country codes. The API creates 3–6 bounded query variants from subject, degree and country only. It does not send name, email, CV, grades or uploaded documents. Search results are transient `unverified_lead` items with retrieval time, query, source URL and a clear non-catalogue status. No field is auto-verified, imported or published.
- **Provider boundary:** the Tavily adapter is server-only, disabled unless `UNIVERSITY_DISCOVERY_ENABLED=true` and `TAVILY_API_KEY` are both present, uses the official Search endpoint, limits each request to basic search and five results per query, disables generated answers/raw content, has an 8-second timeout, validates URLs and returns generic provider errors. Requests are limited to two per authenticated account per hour. No provider key was added to the repository or Render.
- **CRM ownership:** administrators can list administrator assignees, filter assigned/unassigned leads and assign or clear a lead. The server checks the assignee’s current role inside a transaction and writes timeline and audit records. Existing notes, stages, follow-up tasks and manual-only contact behavior remain.
- **Route correction:** `/about` now resolves to one canonical public page.

## Tests, installation and local database

No package dependency was added. The V27 search implementation uses platform `fetch`; `TAVILY_API_KEY` and the disabled feature flag are documented as optional environment entries.

The standard local integration test database was already in an inconsistent, partially migrated state: its ledger stopped at `0025_deferred_catalogue_source_references.sql` while the `nationality_code` column already existed. It was not reset or modified further. A separate database named `proofpath_test_v27` was created inside the existing dedicated local test container on port `55440`; all 37 migrations were applied there for isolated integration testing. Neon was not used by any test or migration command.

Final verification on 12 December 2026: both TypeScript typechecks passed; `npm run test:server` passed all 45 files and 199 tests; `npm run build` passed; the local browser audit passed 281 checks with zero failed routes, tested Student and Administrator sessions, confirmed Student denial of the admin page/API, and verified the discovery-off fallback. Axe ran on 22 routes with zero serious or critical findings. The responsive matrix uses 360, 390, 768, 1024, 1280 and 1440 px on selected public/student/admin routes, with 390/1440 px checks on the remaining listed routes; it is not an exhaustive every-route-at-every-width sweep. Screenshots and the machine-readable audit are in `artifacts/v27-release/browser/`.

## Connected service observations

| Service | Read-only observation | Result |
| --- | --- | --- |
| GitHub | Authenticated `gh` CLI; PR #8 merged; source base `c667a43`; V27 branch initially local-only. | Ready to publish a reviewed feature branch after final validation. |
| Render | `proofpath-atlas-staging-onma`, branch `codex/v9-completion-20261208`, Singapore Free service, auto-deploy disabled. Latest live deployment reported SHA `d0aefcd4bf42c4327f32f4d9440c7cbf1c05a68e` (PR #7 merge), not `c667a43` or V27. | No deployment performed. Public readiness request timed out without a response; health is not verified. |
| Neon | Project `proofpath-ai-v19-staging`, default branch `v19-staging`, PostgreSQL 17, read-only inspection showed 91 tables. `schema_migrations` contains migrations `0001`–`0035`. | Shared schema was not changed. V26 migrations `0036` and `0037` are not applied. A future deployment would need owner approval before startup migrations run. |
| Resend | Read-only domain list returned no domains. | No email sent; production email delivery/domain authentication is not verified. |
| Figma | Connected account detected; no design file was edited. | Existing Cobalt/Jade/Porcelain code tokens remain the design source. |
| Framer | No ProofPath project was returned by a project-name search. | No parallel site was created or edited. |
| Developer docs | Neon MCP, Playwright MCP, Figma MCP and Model Context Protocol documentation were opened directly from the supplied official URLs. No Context7 tool was exposed in this session. | Existing local Playwright is used for browser QA; no MCP configuration or external design project was edited. |

## Known gaps

- The staging deployment is behind the source and the shared database has not applied migrations `0036`/`0037`; V27 source is not live.
- The local readiness endpoint and synthetic Student/Admin browser checks passed. Render health/readiness and staging authenticated checks remain unverified; the synthetic accounts were local only. No Tavily provider call was made.
- Tavily’s current free plan lists 1,000 credits/month and no card requirement, but this owner account’s plan/quota is not verified. Tavily states customer-facing applications are supported, while its terms/AUP and end-user age requirements need owner review before use with ProofPath students. The feature remains off by default. [Tavily pricing](https://www.tavily.com/pricing), [Tavily permitted-use guidance](https://help.tavily.com/articles/5880393096-permitted-use-customer-applications), [Tavily Search API](https://docs.tavily.com/documentation/api-reference/endpoint/search)
- Cloudflare Workers AI and OpenAI adapters exist in local V26 source, but the current Render deployment predates them. Their live configuration is not verified.
- Resend delivery, verified sending domains, bounce/complaint webhooks and authenticated-account email delivery remain unverified.
- The V27 browser matrix checks all listed routes and selected responsive widths, with axe on 22 routes. It does not test every route at all six widths or exhaustively cover alternate themes.
- Payments, premium activation, agency/institution tenancy, broad scheduled crawling, vectors/graph retrieval and native multi-agent operations remain future work or not required for this release.
