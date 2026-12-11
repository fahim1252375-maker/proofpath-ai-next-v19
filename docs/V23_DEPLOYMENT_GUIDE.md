# V23 staging deployment and rollback guide

This guide is for the reviewed V23 change after its draft PR passes CI and receives the required normal review. The current staging service remains on V22; no deployment has been triggered.

## Deploy the reviewed merge

1. Confirm the V23 pull request is approved through the repository's normal review process and merged into `codex/v9-completion-20261208`.
2. Record the exact merge commit SHA and confirm the target branch points to it.
3. In the Render dashboard, open service `proofpath-atlas-staging-onma` (`srv-dccp0n59el5s73ckac2g`) and use **Manual Deploy → Deploy a specific commit** for that exact merge SHA. Auto-deploy is disabled; do not deploy a different branch tip.
4. Wait for the deployment to report `live`. Record its deployment ID, source commit, build result, and start result.
5. Check `https://proofpath-atlas-staging-onma.onrender.com/api/health` and `/api/health/readiness` return HTTP 200. Confirm the public catalogue endpoints remain empty until separately approved records exist.
6. Confirm anonymous `GET /api/admin/research-review/packet` returns 401 and a signed-in student receives 403.
7. Using an owner/admin session, open **V23 research review · 71 candidates** and select **Stage 71 candidates**. Confirm the UI and Neon read-only queries show one batch, 9 source artifacts, 71 records, 813 lineage rows, and 161 quality findings; all candidate records must be `review_required`, all lineage `human_review_required`, and the three public catalogue tables must remain unchanged.
8. Create the final source ZIP from the exact deployed merge commit, excluding `.git`, dependencies, build output, environment secrets, logs, caches, and test data. Include the original handoff ZIP unchanged; verify archive integrity and the SHA-256 checksum. Do not call a pre-merge candidate ZIP a release package.

V23 adds no SQL migration; the live migration ledger should remain at 35, latest `0035_persistent_ingestion_staging.sql`. Render startup currently applies migrations before the service starts, so inspect the startup log and confirm the ledger without manually running SQL.

## Rollback

The previous live target observed before this release was commit `c5cef293346036289e11f10d054f6883d4fcd51b`, deployment `dep-dcdmk167bikc73es9d7g`. If V23 fails health or critical staging checks, use Render's dashboard to deploy that exact previous commit, then confirm the rollback deployment is live and repeat health/readiness checks. V23 adds no migration, so rollback does not require a schema downgrade. Do not automatically delete a staged review batch; if shared Neon staging has already occurred, preserve the audit trail and obtain owner approval for any exact-key cleanup.
