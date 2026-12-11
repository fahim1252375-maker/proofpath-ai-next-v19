# ProofPath AI V22 — Deployment Instructions

V22 is not deployed. The existing Render service is connected to `codex/v9-completion-20261208`; auto-deploy is disabled. Review and merge the V22 PR first, then use an authorized manual staging deployment.

## Before deployment

1. Review the V22 PR and its CI results; merge only after approval.
2. Confirm the merged commit on `codex/v9-completion-20261208` and the Render service branch configuration.
3. Confirm no one has changed the Render start/build commands or environment since the read-only audit. V22 itself changes no environment values, dependencies or migrations.
4. Confirm with the owner that a manual staging deployment is authorized. V22 verification used a disposable local database only.

## Deploy and verify

1. In Render, select `proofpath-atlas-staging-onma` and manually deploy the approved merged commit. Do not deploy the feature branch directly.
2. The existing startup runs `npm run db:migrate:compiled && npm run start:compiled`. Migration 0035 remains the latest; the migration runner should find all 35 already applied. Do not run a separate command against shared Neon as part of this V22 handoff.
3. Confirm deployment reaches `live`, then check `/api/health` and `/api/health/readiness`.
4. Read the university, programme and scholarship public endpoints and confirm they continue to return only approved/published records. Empty arrays are expected until evidence review authorizes publication.
5. Check the homepage, About, search and catalogue pages; verify social/canonical metadata, responsive navigation and the student workspace routes. Check `/app/atlas` to confirm the deferred globe chunk loads only when its route is opened.
6. Record the deployment commit and health results. Do not import or publish research candidates as part of deployment.

## Rollback

Use Render's deploy history to restore the previous live V21 commit `e85334425c85cbc37fde4fb2a616682869bdba02` if the V22 runtime fails. V22 includes no database migration, so no schema rollback is needed.
