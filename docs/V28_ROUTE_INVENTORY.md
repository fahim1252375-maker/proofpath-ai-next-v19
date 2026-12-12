# ProofPath AI V28 route inventory

Routes are derived from `src/App.tsx` on the V28 branch. “Source implemented” means a route is wired to a page component; it is not a statement that the route is live or that every interaction has been independently verified. Authentication and API authorization remain server-enforced.

| Group | Route inventory | Access and source status |
| --- | --- | --- |
| Public home and catalogue | `/`, `/about`, `/search`, `/universities`, `/universities/:id`, `/programs`, `/programs/:id`, `/scholarships`, `/scholarships/:id`, `/opportunities` | Public pages; catalogue APIs are published-record only. Source implemented. Live catalogue counts are zero in the connected database snapshot. |
| Public company and product | `/contact`, `/product`, `/how-it-works`, `/for-students`, `/for-universities`, `/for-consultants`, `/pricing`, `/trust`, `/faq`, `/ai-architecture`, `/book-demo`, `/features/:slug` | Public marketing and inquiry pages. Pricing and partnership material is informational; no paid checkout. Source implemented. |
| Authentication and policies | `/login`, `/register`, `/onboarding`, `/forgot-password`, `/reset-password`, `/verify-email`, `/privacy`, `/terms`, `/data-retention`, `/refunds` | Public route shell; account writes use CSRF/session controls. Source implemented; live email delivery is not verified. |
| Public resources and technical docs | `/atlas-preview`, `/resources`, `/docs`, `/docs/data`, `/docs/ai`, `/docs/mcp`, `/docs/prompts` | Public informational routes; source implemented. |
| Student workspace | `/app`, `/app/opportunities`, `/app/opportunities/:id`, `/app/universities`, `/app/universities/:id`, `/app/programs`, `/app/programs/:id`, `/app/scholarships`, `/app/scholarships/:id`, `/app/preview-catalogue`, `/app/preview-catalogue/:previewId`, `/app/compare`, `/app/atlas`, `/app/scholarship-matches`, `/app/pathfinder-roadmap`, `/app/copilot`, `/app/applications`, `/app/deadlines`, `/app/tests`, `/app/budget`, `/app/research`, `/app/saved-searches`, `/app/cv-studio`, `/app/cv-studio/:id`, `/app/documents`, `/app/writing`, `/app/readiness`, `/app/pathfinder`, `/app/pathfinder/matcher`, `/app/intelligence`, `/app/discover-universities`, `/app/profile`, `/app/settings`, `/app/help`, `/app/pilot-feedback` | Authenticated workspace; user records are account-scoped. Published catalogues are distinct from private research preview. Source implemented; exact live role/browser status is not claimed by this route list. |
| Administrator workspace | `/app/admin`, `/app/admin/contact`, `/app/admin/commercial`, `/app/admin/analytics`, `/app/admin/catalog`, `/app/admin/requirements`, `/app/admin/catalogue-ops`, `/app/admin/catalogue-review`, `/app/admin/completion`, `/app/admin/research-review`, `/app/admin/scholarships` | Authenticated admin UI plus server-side `requireAdmin` for privileged APIs. Human decisions and publication remain gated. Source implemented; no V28 research decision or publication was made. |

## API and persistence map

The server mounts authentication, profiles, account controls, opportunities, applications, tasks, notifications, Copilot, MCP, comparison, intelligence, university discovery, contact/CRM, commercial plans, education, scholarships, tests, budgets, research, Pathfinder, CV, documents, writing, readiness, ingestion, catalogue review and admin operations. API coverage is supported by the 45 server test files; the final V28 run is reported in [V28 completion status](V28_COMPLETION_STATUS.md).

## Additional admin operation

V28 adds `GET /api/admin/integrations/readiness` and an administrator analytics panel at `/app/admin/analytics`. The endpoint is behind the existing administrator router and reports configuration booleans and provider names only. Each provider status explicitly says that no delivery/search/provider request was attempted. Payment checkout remains disabled. No credential values are serialized.
