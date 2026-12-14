# Staging Readiness Report

**Status: BLOCKED — no deployment performed.**

- Render service: `proofpath-atlas-staging-onma` (`srv-dccp0n59el5s73ckac2g`); configured branch `codex/v9-completion-20261208`; auto-deploy is off; health path `/api/health`.
- Last observed deployment: `d0aefcd4bf42c4327f32f4d9440c7cbf1c05a68e` (`dep-dce311utlv9c73dgjh8g`, Dec 11). It predates the verified current base commit `30eb8ec…`.
- Startup command runs compiled migrations before the server: `npm run db:migrate:compiled && npm run start:compiled`.
- Neon project/branch metadata identify `proofpath-ai-v19-staging` / `v19-staging` in Singapore, PostgreSQL 17. The effective Render `DATABASE_URL` and linked env groups are not exposed in read-only metadata. Therefore connection isolation from production is **not proven**.
- Service-level environment variable names observed without values include `DATABASE_URL`, `SESSION_SECRET`, `REVIEW_DECISION_LEDGER_ENABLED`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY`, `PUBLIC_APP_URL`, `HOST`, `NODE_ENV`, and `TRUST_PROXY_HOPS`. The effective storage-provider configuration and persistent-storage health still require owner verification.
- Before deploying: owner must privately compare Render's effective database host/name with the Neon staging branch, verify env groups and storage, confirm a verified backup and rollback path, and approve the exact merge commit. Do not deploy while any check is uncertain.
- No Render configuration, Neon branch, database or deployment was modified.
