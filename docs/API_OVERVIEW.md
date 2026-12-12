# API overview

ProofPath exposes a JSON API from the Express application. This document summarizes route families mounted in `server/src/app.ts`; it is not a complete OpenAPI contract. Request schemas, response fields, rate limits and authorization rules are defined in each route module and its tests.

## Route families

| Prefix | Purpose | Source |
| --- | --- | --- |
| `/api/health` and `/api/health/readiness` | Database-backed health and configuration summary | `server/src/app.ts` |
| `/api/auth` | Registration, sessions, CSRF, verification and account recovery | `server/src/modules/auth/routes.ts` |
| `/api/profiles`, `/api/account` | Student profile and account preferences/export | `server/src/modules/profiles/routes.ts`, `accounts/routes.ts` |
| `/api/education`, `/api/scholarships`, `/api/opportunities` | Published catalogue reads, detail records, matching and saved items | `education`, `scholarships`, `opportunities` route modules |
| `/api/applications`, `/api/tasks`, `/api/pathfinder`, `/api/readiness` | Student application, task and planning workflows | Corresponding `server/src/modules/*/routes.ts` |
| `/api/documents`, `/api/cvs`, `/api/writing` | Authenticated student document and writing workflows | Corresponding route modules |
| `/api/copilot`, `/api/intelligence`, `/api/discovery` | Grounded assistant, matching and optional unverified discovery leads | Corresponding route modules |
| `/api/mcp` | Authenticated read-only catalogue MCP request boundary | `server/src/modules/mcp/catalogue-router.ts` |
| `/api/research`, `/api/research-review/preview` | Student-owned research items and a separately allowlisted candidate preview | Research route modules |
| `/api/commercial` | Plans, subscriptions, enquiries and pilot feedback | `server/src/modules/commercial/routes.ts` |
| `/api/admin/*` | Administrator-only research, catalogue, readiness, CRM and operational workflows | Admin mounts in `server/src/app.ts` and feature route modules |

Other student routes include compare, currencies, notifications, budgets and test plans. See [`server/src/app.ts`](../server/src/app.ts) for the complete current mount list.

## Request security

- Browser sessions use HTTP-only session cookies and a separate CSRF token cookie/header pair. Obtain a token with `GET /api/auth/csrf` and send it as `x-csrf-token` on state-changing requests.
- `Origin` checks and configured exact-origin CORS rules apply to browser requests. Do not disable these checks to make a client work.
- Routes enforce account ownership, student/admin role, or administrator authorization as appropriate. A UI control is not an authorization boundary; preserve server-side checks.
- Public education and scholarship catalogue routes return published records. Private research-review data uses separate administrator and allowlisted preview routes.
- Rate limits and request schemas are enforced by route modules. Respect the returned HTTP status and JSON error object; do not assume every route shares identical pagination or response schemas.

## Health and readiness

- `GET /api/health` checks database connectivity and returns a compact status.
- `GET /api/health/readiness` reports database and provider configuration state. It does not call AI, send email, search externally, validate provider quota or prove deployment health.
- `GET /api/admin/integrations/readiness` is administrator-only and also reports configured service states. Configuration presence is not a successful live integration test.

## Authoritative route details

- API mounting and global middleware: [`server/src/app.ts`](../server/src/app.ts)
- Route implementation: [`server/src/modules/`](../server/src/modules/)
- Route inventory from the V28 audit: [`V28_ROUTE_INVENTORY.md`](V28_ROUTE_INVENTORY.md)
- AI, retrieval and MCP behavior: [`LIVE_AI_ARCHITECTURE.md`](LIVE_AI_ARCHITECTURE.md)
- PostgreSQL schema changes: [`server/db/migrations/`](../server/db/migrations/)

There is no generated OpenAPI/Swagger specification in this repository snapshot. When an external stable API contract is needed, add and validate a versioned schema before treating this internal route summary as a client integration guarantee.
