# ProofPath AI V19 — Deployment Report

## Current Render state

- Service: `proofpath-atlas-staging-onma`
- Region: Singapore
- Plan: Free
- Auto-deploy: off
- Health path: `/api/health`
- Live deploy: commit `e85a97f908917a67af89beefd4550460ae2a2a7c` (the new local email/auth changes are not deployed)
- Current service variables include `DATABASE_URL`, `SESSION_SECRET`, `PUBLIC_APP_URL`, `EMAIL_PROVIDER`, `EMAIL_FROM` and `RESEND_API_KEY`; no `BREVO_API_KEY` is configured.

## Current Neon state

- Project: `proofpath-ai-v19-staging`
- Branch: `v19-staging`
- Database: `proofpath_ai_v19`
- Role: `proofpath_v19_app`
- PostgreSQL: 17.12
- Migration ledger: 35 through `0035_persistent_ingestion_staging.sql`

## Verdict

The existing staging service is live and its public health/readiness endpoints return 200. The current readiness response reports `email.configured=true` with provider `resend`; this confirms configuration shape, not a new application-triggered delivery in this pass. Owner verification, first-admin access, authenticated QA and catalogue publication remain blocked or owner-gated. No deployment, Render mutation, migration or database write was performed in this pass.
