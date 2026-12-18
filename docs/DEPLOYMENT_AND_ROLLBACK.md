# Staging Deployment and Rollback Runbook

This runbook is for the existing ProofPath **staging** service only. Production resources are out of scope.

## Verified pre-release target

- Repository: [fahim1252375-maker/proofpath-ai-next-v19](https://github.com/fahim1252375-maker/proofpath-ai-next-v19)
- Render service: `proofpath-atlas-staging-onma`
- Render service URL: <https://proofpath-atlas-staging-onma.onrender.com/>
- Linked branch: `codex/v9-completion-20261208`
- Auto-deploy: off; trigger a manual deploy after the PR merge.
- Start command: `npm run db:migrate:compiled && npm run start:compiled`
- Health path: `/api/health`
- Neon target, owner-confirmed and independently matched to Neon resources: project `proofpath-ai-v19-staging`, branch `v19-staging`, database `proofpath_ai_v19`.
- Before this release, staging was live at commit `6d1a26dc5d5d1927d014de9dd6d1c532a6508f27`. Render deployment `dep-dch8m9cs728c73c99cjg` was live.

The Neon connection string was not displayed or copied. The service’s Render environment names include `DATABASE_URL`; the owner previously confirmed that it targets the staging project/branch/database above.

## Release sequence

1. Review the PR diff and verify that research artifacts, `.env`, credentials and personal records are excluded.
2. Require successful GitHub CI and secret scan for the PR head. Confirm the merge SHA is on `codex/v9-completion-20261208`.
3. Before deployment, record the current staging commit and deploy ID, confirm the Neon target and migration ledger, and capture a pre-migration timestamp within the active Neon history window.
4. Confirm the pending migration set. Render’s startup command applies it automatically using the compiled migration runner; do not separately run a local migration command with the Render database URL.
5. Trigger a manual deploy for the exact merge commit. Monitor the deployment until Render reports `live`; a queued or accepted trigger is not a successful deployment.
6. Verify `/api/health`, `/api/health/readiness`, login/CSRF, public catalogue endpoints, published-only access boundaries, `/docs`, and the deployed commit in Render.

## Database migration safety and recovery

The staging schema ledger was observed through `0069_catalogue_source_review_snapshots.sql`. Migrations `0070`–`0075` are pending in the release source. They add account-scoped tables/columns, indexes, constraints and audit history; none drops research/catalogue rows. The runner uses an advisory lock and a transaction per migration. A disposable local PostgreSQL rehearsal must pass before release.

The Neon staging project has a six-hour history window. The Neon MCP snapshot list was empty at the pre-release check, so there was no named manual snapshot to rely on. Record the exact pre-migration time and keep the operation within this history window. If recovery is required, Neon Instant Restore can restore the branch to a point before the change and creates an automatic backup branch; it overwrites the branch’s entire database timeline and briefly interrupts connections. This is an owner/incident action, not a routine rollback. Verify the restored data and Render connection target before resuming traffic.

Because the pending changes are additive, first rollback option for an application defect is to redeploy the prior live application commit while leaving the additive schema in place. Do not reverse schema changes with ad hoc destructive SQL. If data recovery is required, stop and follow the approved Neon restore procedure.

## Post-deploy checks

- `GET /api/health` returns 200 and database connected.
- `GET /api/health/readiness` returns 200 and accurately describes provider configuration.
- Login, CSRF, student routes, agency membership, institution authorization and administrator routes behave as expected.
- `/api/education/universities`, `/api/education/programs` and `/api/scholarships` return only published rows. Zero results are valid and must not be filled with candidates.
- Student, agency and administrator browser QA uses distinct authorized test accounts. Do not claim an authenticated role check without observing the actual role.
- `/docs` reflects implemented, locally tested, staging verified, configuration-required and planned states separately.
- Inspect Render deploy status and recent logs for startup/migration errors. Record the exact merge SHA and deployment ID.

## Rollback boundaries

Render application rollback does not undo database migrations or external side effects. A Neon point-in-time restore overwrites all databases on the branch and requires a deliberately chosen timestamp. Do not use a restore or change `DATABASE_URL` without a verified target, recovery owner and explicit incident authorization.
