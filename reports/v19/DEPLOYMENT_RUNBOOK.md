# V19 Owner Deployment Runbook

This runbook is for the owner’s connector-enabled ChatGPT session. Do not run it from this local workspace without account authorization.

1. Select the canonical GitHub repository/branch `codex/v9-completion-20261208` only after reviewing its dirty-worktree state and preserving the current changes.
2. Confirm Render and Neon show a genuinely free plan with no card, paid upgrade or charge authorization.
3. Create one isolated Neon staging database/project. Store `DATABASE_URL` only in the provider secret manager.
4. Create one Render Free Web Service from the repository. Use the checked-in `render.yaml` or equivalent settings: build `npm ci --include=dev && npm run build`; start `npm run db:migrate:compiled && npm run start:compiled`; health `/api/health`.
5. Set `NODE_ENV=production`, `HOST=0.0.0.0`, the Render `PORT`, exact `PUBLIC_APP_URL`, `COOKIE_SECURE=true`, `TRUST_PROXY_HOPS=1` only when Render is the trusted proxy, and exact `CORS_ORIGINS` if split-origin access is used.
6. Apply migrations only to the isolated Neon staging database and verify the ledger.
7. Independently fetch the Render HTTPS URL, `/api/health`, `/api/health/readiness`, `/docs`, authentication and one synthetic student workflow.
8. Record cold-start, ephemeral-filesystem and any free-tier limitations. Do not claim production readiness from a free demo alone.
