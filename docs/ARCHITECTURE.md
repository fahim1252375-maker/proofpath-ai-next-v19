# Architecture Snapshot

**Source checked:** V29 merge `b335744a0ddcba829e206542b09f48d6daafd871` plus local V30 changes.

## Application

- React 19, TypeScript and Vite serve the browser app; React Router uses lazy route modules.
- Express 5 serves JSON/SSE APIs and production static assets.
- PostgreSQL is accessed through `pg` and Drizzle; ordered SQL migrations live in `server/db/migrations`.
- Zod validates API payloads. Authentication is session-based with server-side role checks, CSRF and origin handling; Helmet and per-route rate limits are present in current source.
- Tests use Vitest and Supertest; browser QA uses Playwright and Axe.

## Data and boundaries

Student profile, application and task data is account-scoped in the current role model. Public catalogue APIs are intended to expose published records; research review and reviewer ledgers are administrator-only. Current inspected source ends at migration `0037_commercial_crm_pilot_foundations.sql`. The workspace and consent migrations described by the unavailable V30 reference archive are not present, so no agency/institution tenant boundary is claimed.

## AI and retrieval

Provider adapters are server-side. Retrieval is PostgreSQL-based and published-data focused; AI output does not establish eligibility or approval. Live calls, provider terms, quotas, external search, email and model quality are deployment-specific and were not verified in this local pass.

## Deployment

Render configuration exists in `render.yaml`, but this work did not inspect or modify Render. Container startup invokes database migrations, so deployment must be an explicit owner action after reviewing migrations and rollback procedures. No cloud migration or deployment was performed.
