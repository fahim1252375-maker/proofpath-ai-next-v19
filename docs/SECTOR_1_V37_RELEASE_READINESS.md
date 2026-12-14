# Sector 1 V37 Release Readiness

Status: **not approved for production release**. The local backend worktree is verified; provider lifecycle, source review, operational scheduling, retention decisions and external security assessment remain open.

## Environment/configuration register

Provide secrets through the deployment secret manager. Never commit `.env` or copy values into logs.

| Capability | Relevant configuration | Current behavior / owner action |
| --- | --- | --- |
| PostgreSQL | `DATABASE_URL` | Required. Use disposable local database for rehearsals. Owner must provision production backups, TLS and least-privileged roles before release. |
| Web/session/CORS | `PUBLIC_APP_URL`, `CORS_ORIGINS`, `TRUST_PROXY_HOPS`, existing auth/session settings | Set exact trusted HTTPS origins and proxy count; run production cookie/session review. |
| Email | `ALERT_EMAIL_DELIVERY_ENABLED`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_API_KEY` or `RESEND_API_KEY` / `BREVO_API_KEY`, optional `EMAIL_BASE_URL`, `EMAIL_REPLY_TO`, `EMAIL_TIMEOUT_MS` | Outbox worker is disabled by default. Owner must configure a verified sender and run provider sandbox/synthetic tests before enabling. Provider acceptance is not delivery confirmation. |
| Malware scanning | `DOCUMENT_MALWARE_SCAN_ENABLED`, `CLAMAV_HOST`, `CLAMAV_PORT` | Optional ClamAV TCP scanner; default port 3310. Must be tested against a real isolated scanner before labeling scans active. Do not expose scanner to untrusted networks. |
| Local OCR | Tesseract binary + language packs; `pdftoppm` for PDF conversion | No cloud credential. OCR fails gracefully when binaries/language packs are absent. Supported PDF OCR is limited to first five pages and review remains required. |
| AI providers | `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` or provider-specific Cloudflare/OpenAI values, optional embedding settings | Configuration-only readiness; no live provider result is claimed. Owner must approve service, privacy terms, cost/quota and test real invocation before enabling. |
| SSLCOMMERZ sandbox adapter | `SSLCOMMERZ_SANDBOX_ENABLED=true`, `SSLCOMMERZ_SANDBOX_STORE_ID`, `SSLCOMMERZ_SANDBOX_STORE_PASSWORD`, HTTPS `PUBLIC_API_BASE_URL` | Adapter tests use fake fetch only. Checkout route, transaction persistence lifecycle and IPN endpoint are absent. Credentials alone do not enable checkout. |
| Object storage | None implemented | No S3/R2 provider, private bucket policy or signed access. Document bytes remain in PostgreSQL. Owner approval and a migration/retention design are required before moving data. |
| Visa source registry | No external credential | Empty by design. Platform administrators must enter official sources and a different administrator must review/publish. Freshness cutoff is enforced. |

## Local migration rehearsal

Use a dedicated disposable PostgreSQL database only. Current migration head is `0057_country_visa_guidance_registry.sql`.

1. Take a local disposable database snapshot before rehearsal if it contains fixtures that must be preserved.
2. Set `DATABASE_URL` to that disposable database (never a shared Neon URL).
3. Run `npm run db:migrate` and confirm the runner lists each newly applied migration.
4. Run it again and confirm it reports no changes.
5. Run `npm run typecheck:server` and the full server suite against the same disposable database.

The migration runner is forward-only; there is no automatic down migration. If a local rehearsal needs reversal, discard/restore that disposable database from its pre-rehearsal snapshot. Production rollback must use a separately reviewed backup-restore plan; do not hand-edit or rewrite an applied migration.

## Deployment and operations still required

- Owner-approved production release window and environment/config review; no deployment was performed.
- Backup/restore rehearsal, retention policy, monitoring, alerting and incident ownership.
- Approved job runner/scheduler for `server/scripts/generate-user-alerts.ts`; no Render cron/job was configured or verified.
- Real email provider test with consented test mailbox; calendar provider OAuth/sync remains unimplemented.
- Real malware scanner service test; scanner queue/quarantine/retry worker remains unimplemented.
- Decide/document document storage architecture and backup/retention for current PostgreSQL binary content.
- Human review process for catalogue and visa content, including source permission, update cadence, correction handling and rollback.
- Formal privacy/legal review for student data, agency contact processing, visa wording and jurisdictional retention.
- RAG human-labelled query set and evaluation sign-off.
- Pricing/entitlement approval and full payment lifecycle before any checkout implementation or sandbox transaction.
- Penetration test and production authorization/cookie/CORS/proxy review.

## Health and readiness semantics

- `/api/health` verifies database connectivity only.
- `/api/health/readiness` reports database plus provider configuration state; configuration does not prove a live external request works.
- `/api/admin/integrations/readiness` is admin-only and reports integration readiness/disabled billing state. It must not be used as a claim that email, AI or payments were provider-tested.

## External dependency register

| Dependency | State | Exact owner decision/permission needed |
| --- | --- | --- |
| Resend or Brevo | Adapter present, unverified | Supply server-side credentials, verify sending domain/from address, approve content/privacy and enable worker after a real test |
| ClamAV | Optional adapter present, synthetic tests only | Provide isolated scanner host/port and approve operational scan policy |
| Tesseract/poppler | Local OCR path | Install/maintain OS binaries and needed language packs in deployment image |
| AI provider | Adapter/configuration path | Choose provider/model, approve cost/privacy/retention and supply secret securely |
| SSLCOMMERZ | Sandbox-only adapter primitive; no account/test performed | Owner merchant sandbox registration/credentials, approved price/terms and a complete reviewed checkout/IPN lifecycle |
| S3-compatible/R2 storage | Not implemented | Choose provider, approve cost/data region/retention, supply private bucket credentials and authorize migration design |
| Calendar provider | Not implemented as sync | Choose provider, OAuth application, scopes and consent/legal review |

No external provider is marked live or verified in this release readiness document.
