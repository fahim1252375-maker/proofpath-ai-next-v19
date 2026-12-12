# Architecture Snapshot

**Source checked:** V29 merge `b335744a0ddcba829e206542b09f48d6daafd871` plus local V30 changes.

## Application

- React 19, TypeScript and Vite serve the browser app; React Router uses lazy route modules.
- Express 5 serves JSON/SSE APIs and production static assets.
- PostgreSQL is accessed through `pg` and Drizzle; ordered SQL migrations live in `server/db/migrations`.
- Zod validates API payloads. Authentication is session-based with server-side role checks, CSRF and origin handling; Helmet and per-route rate limits are present in current source.
- Tests use Vitest and Supertest; browser QA uses Playwright and Axe.

## Data and boundaries

Student profile, application and task data remains account-scoped. Public catalogue APIs expose published records; research review and reviewer ledgers are administrator-only. Local additive migrations `0038_customer_workspaces.sql` and `0039_workspace_student_data_consent.sql` add agency/institution workspace memberships, hashed invitations, append-only audit events, and a sequence-ordered consent ledger bound to a membership instance. Agency managers see only the explicitly consented summary scopes; counsellors require assignment; analysts and institution workspaces cannot access individual study records. Removing and re-inviting a student does not revive a prior consent. Creating a workspace does not verify the organization. These migrations are local branch work and have not been applied to shared Neon.

Public university, programme and scholarship detail routes return published-record evidence only. Their Evidence Passport surfaces field claims and source links, publisher/type, saved review dates and source snapshot hashes where the database has them. Internal reviewer identifiers and notes are excluded; public conflict status is not currently modeled.

## AI and retrieval

Provider adapters are server-side. Retrieval is PostgreSQL-based and published-data focused; AI output does not establish eligibility or approval. Live calls, provider terms, quotas, external search, email and model quality are deployment-specific and were not verified in this local pass.

## Deployment

Render configuration exists in `render.yaml`, but this work did not inspect or modify Render. Container startup invokes database migrations, so deployment must be an explicit owner action after reviewing migrations and rollback procedures. A fresh disposable PostgreSQL rehearsal applied migrations through `0039`; no cloud migration or deployment was performed.
