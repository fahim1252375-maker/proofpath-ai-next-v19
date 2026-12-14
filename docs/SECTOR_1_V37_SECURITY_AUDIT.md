# Sector 1 V37 Security Audit

Scope: static review of the current backend worktree, targeted ownership/tenant tests, V37 visa guidance and payment-adapter code, full server suite, and dependency audit on 2026-12-13. This is not a penetration test or production configuration audit.

## Controls observed

- App has Helmet, disabled `x-powered-by`, validated CORS origin allowlist, bounded `TRUST_PROXY_HOPS`, scoped JSON body limits, optional session attachment and a common error handler that masks internal exception details for 500 responses.
- Existing auth routes enforce session/CSRF behavior; unsafe cookie-authenticated actions use `requireCsrf` on reviewed route families. Authentication, recovery and session behavior are covered by the server suite.
- Tenant routes call workspace membership/status/role checks server-side. CRM student details require current sharing consent and appropriate role/assignment; CSV/report permissions differ by workspace role. Consent ledger and workspace events are preserved.
- Institution student data remains workspace-scoped. Student enquiry identity is session-derived; staff-only decision notes are not returned through student portal routes. Institution identity review notes are not returned to owner view.
- Student journey and document operations query using the authenticated user ID. Visa document references require an active document owned by the same user. Account export selects the caller’s data; deletion cascades or redacts under existing policies.
- Catalogue and MCP retrieval are restricted to published records with permitted official source references. MCP transport is authenticated and read-only.
- Document upload validates the declared file type against file signatures, limits file size, uses a sanitized name, stores private bytes, checks ownership for download, emits audit events and blocks downloads when the scanner reported infection. OCR requires consent, verifies source hash, stores extraction as `needs_confirmation`, and erases derived text on consent revocation.
- V37 visa guidance is hidden while draft, requires a second administrator for publication, omits expired entries from student reads, and keeps append-only review events. No source records are seeded by migration.
- V37 payment adapter exposes only sandbox endpoints, requires a specific enable flag and sandbox credential variables, pins the gateway hostname, does not log credentials and confirms IPN data through the sandbox order-validation API. It is not wired to a route or payment lifecycle.
- Reminder outbox verifies current preference before sending and suppresses pending/retry records after opt-out. Logs are aggregate state only. Resend request idempotency is passed through; Brevo and Mailpit adapters do not provide the same provider-level deduplication key.

## Local verification

- Full server suite before V37 changes: 65 files / 253 tests passed.
- Final full server suite: 67 files / 258 tests passed, including the V37 Visa source registry test.
- V37 Visa registry integration test covers empty state, non-admin denial, draft privacy, self-review denial, second-admin publication, stale expiry, review queue and append-only history.
- V37 payment adapter unit tests use injected fake fetch; they verify no call while disabled, sandbox URL pinning, callback validation and malformed-value rejection. No real provider request was made.
- `npm audit --audit-level=moderate` reported zero vulnerabilities after V37 changes. No dependency was added for V37.
- `git diff --check -- server` and the V37 documentation diff check passed.

## Findings and limits

1. **High operational limitation — no payment lifecycle.** The current V37 payment code is an adapter primitive, not checkout/webhook handling. No IPN endpoint, provider event deduplication, settlement validation workflow, invoice lifecycle or paid entitlement transition exists. Keep checkout disabled.
2. **High data-protection limitation — document bytes use PostgreSQL.** This is private and owner-checked locally, but there is no object-storage provider, signed upload/download, storage encryption/key-rotation validation or object retention worker. Deployment backup/security settings must account for document bytes inside the database.
3. **Reliability limitation — malware scan is synchronous and optional.** No durable scan queue, retry schedule or quarantine store exists. `not_configured` and scanner errors must never be rendered as clean.
4. **Reliability limitation — provider idempotency differs.** The email outbox is database-idempotent, but a crash after provider acceptance and before database commit may result in a repeated send for providers that do not honor an idempotency key. Resend gets a stable key; other providers remain at-least-once.
5. **Privacy policy limitation — retention and legal basis are incomplete.** Account export/deletion exists, but workspace/CRM retention periods, lawful-contact policy and jurisdiction-specific retention have not received legal approval or deployed automation review.
6. **External integrity limitation — catalogue/visa facts need human evidence review.** The code separates candidates and published data, but neither database presence nor a source URL alone establishes a fact. No V37 visa sources are preloaded or verified.
7. **Evaluation limitation — RAG quality is unscored.** The documented human-labelled query set is missing; no groundedness or retrieval score is asserted.

No confirmed critical injection or cross-tenant data leak was found in the covered paths. The test suite is regression evidence, not proof that all paths are secure. Independent penetration testing, threat modeling and production secret/configuration review remain required before launch.

## Secret and production boundaries

- No secrets were printed or changed.
- No production/shared Neon or Render writes, live payment, email delivery, paid AI request or production webhook interaction occurred.
- No S3/R2 credentials or credentials for any new provider were requested or installed.
