# ProofPath AI V28 staging release and rollback guide

This is a proposed owner-run checklist, not deployment approval. V28 has not been deployed.

## Pre-deployment review

1. Review the final feature branch diff and GitHub checks. The V28 branch is based on merged PR #9; do not recreate PR #9.
2. Review these pending shared-Neon migrations before any deployment:
   - `0036_cloudflare_ai_usage_and_free_quota.sql`
   - `0037_commercial_crm_pilot_foundations.sql`
3. Obtain a Neon point-in-time restore/branch plan, rehearse the exact migration set on a disposable clone, and confirm idempotent rerun behavior.
4. Review Render environment variable names through Render’s secret manager. Do not paste values into chat, logs, PRs or this package.
5. Confirm the Cloudflare plan/quota and model terms, Resend verified sending domain, Tavily terms/quota, and whether the owner wants any of those providers enabled. Do not infer readiness from a configured variable.
6. Confirm catalog counts and governance invariants before and after migration. The 71-candidate batch must remain private and review-required.

## Environment/configuration names present in source

AI: `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`/`OPENAI_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`; optional OpenAI base/model settings are documented in `docs/LIVE_AI_ARCHITECTURE.md`.
Email: `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_API_KEY` or `RESEND_API_KEY`, and existing base URL settings.
Discovery: `UNIVERSITY_DISCOVERY_ENABLED`, server-only `TAVILY_API_KEY`.
Database/application: `DATABASE_URL`, `SESSION_SECRET`, `PUBLIC_APP_URL`, `TRUST_PROXY_HOPS`, `HOST`, `NODE_ENV`.

This list describes source configuration only. It does not authorize setting secrets, enable live paid APIs, or assert the owner’s account contains valid values. No payment-provider environment variables exist because checkout is not implemented.

## Deployment gates

Require explicit owner approval for the exact merge/deploy SHA, migrations, provider activation and any production changes. Use a staging-only Render manual deploy with the auto-deploy setting unchanged. Verify `/api/health`, `/api/health/readiness`, protected integration readiness as admin, student/admin access separation, catalogues, and migration ledger. Never publish candidates as part of deployment.

## Rollback

1. Pause the Render service’s traffic or restore the prior deployment using Render’s dashboard; record both SHAs.
2. Disable only newly approved provider feature flags through the Render dashboard. Do not delete secrets without owner direction.
3. Do not reverse database migrations with destructive SQL. Restore a Neon branch/PITR snapshot or apply a reviewed forward repair migration after owner approval.
4. Recheck session/auth, public catalogue counts, private review batch counts and audit logs.
5. Preserve deployment logs and the release ZIP/checksum as incident evidence.

The actual migration rollback is not proven until an owner-authorized staging rehearsal is complete.
