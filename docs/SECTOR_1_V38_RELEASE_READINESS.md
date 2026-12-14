# V38 Release Readiness

## Decision

**Not approved for production release.** Local code and selected local tests are present, but production dependencies, legal approval, provider verification, full migration rehearsal and independent security assessment remain outstanding.

## Ready locally

- Student, Agency and Institution V37 APIs and authorization preserved.
- Sandbox-only checkout/session/IPN lifecycle code, gated by provider configuration and a priced available plan.
- S3-compatible private storage adapter and owner-bound upload/download route architecture; PostgreSQL storage remains the default.
- Durable malware scan and private object deletion worker queues.
- OCR candidate type hints, correction history and consent revocation.
- Email preflight with no-send semantics; calendar encryption/mapping primitives.
- Disabled-by-default retention policies, legal-hold records and a no-delete dry-run.
- Review-first catalogue and visa source workflow retained; no facts were added.

## Release gates

1. Approve plan prices, billing terms, currencies, cancellation/refund policies, tax/invoice rules, and sandbox checkout scope.
2. Supply SSLCOMMERZ sandbox credentials through a secret manager; verify official transaction validation and callback behavior with a controlled sandbox purchase. Keep live checkout disabled.
3. Choose private S3/R2 provider, configure private bucket, access policy, CORS/upload policy and abandoned-upload lifecycle, provide least-privilege credentials, and run upload/download/delete verification.
4. Run an actual ClamAV health/scan test, including safe EICAR fixture in isolated test infrastructure, before enabling the scan worker.
5. Verify sender domain and email provider with an owner-approved test recipient; separately configure bounce/complaint processing and do not equate provider acceptance with inbox delivery.
6. Select Google or Microsoft calendar, register OAuth app, approve least-privilege scopes, configure token encryption secret and test consent/revocation/create/update/delete end to end.
7. Decide whether/which AI provider may incur cost, approve request privacy and quotas, then make a minimal controlled invocation. Record actual cost and provider response evidence.
8. Create human-adjudicated RAG relevance/citation dataset and run the pinned evaluator. No score exists until this is complete.
9. Legal/owner approval for retention classes, time limits, lawful-contact policy, deletion scope and holds. Automated deletion remains disabled until a separately reviewed worker is implemented.
10. Perform independent authorized penetration test and resolve high-risk findings.
11. Run fresh PostgreSQL migration replay and second-run no-op against a newly created disposable database; rehearse backup/restore. Confirm migration 0066 is the current head.
12. Configure real production scheduler, health/error alerts, secret rotation, backups/PITR and incident runbooks through the infrastructure owner.
13. Sector 2 verifies every API mapping against the V38 contracts; run client compatibility checks only in its own frontend worktree.

## Provider and permission matrix

| Capability | Current status | Owner permission/configuration |
|---|---|---|
| SSLCOMMERZ | Sandbox code only; no request/test | Sandbox merchant ID/password, HTTPS callback host, approved priced plan and one controlled sandbox transaction. Live charges require separate approval and are not implemented. |
| S3/R2 | SigV4 code only; no bucket call | Choose provider; private bucket, least-privilege keys, endpoint, region, upload policy/CORS and lifecycle. No paid storage was activated. |
| ClamAV | Adapter + durable queue; fake scanner tests | Isolated reachable ClamAV service and owner approval to run EICAR test. |
| Email | Existing adapters/outbox; preflight only | Verified sender, provider key in secret store, test-send approval and delivery/bounce webhook setup. |
| Calendar | Interface/token crypto only | Provider choice, OAuth app/client secret, redirect URIs, minimal scopes and token key. |
| AI | Existing adapters; config report only | Provider/model selection, explicit paid-use authorization when applicable, server-side API key, quota/cost caps and privacy review. |
| Retention | Disabled drafts/dry-run | Owner/legal decision on retention schedule and legal basis; separate approval for deletion execution. |
| Security | Local review only | Independent penetration test and production infrastructure security review. |

## Migration / application fallback

Do not deploy migrations or services from this branch automatically. Use the production owner's approved backup, maintenance and migration process. Migrations are additive. If application rollback is necessary, roll back application code while retaining additive schema until a reviewed forward fix; do not drop lifecycle/audit tables as an unreviewed rollback.
