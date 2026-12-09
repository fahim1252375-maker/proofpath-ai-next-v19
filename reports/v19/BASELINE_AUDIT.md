# ProofPath AI V19 Baseline Audit

Date: 2026-12-09 (Asia/Dhaka)
Repository: `/Users/md.minhazurrahmanfahim/proofpath/canonical-2h-baseline-20261205-111737`
Branch: `codex/v9-completion-20261208`
HEAD: `51c54dbb4a1a94d795e85c73d6db243f0887be5a`

## Preservation boundary

The checkout was already dirty before V19 work: 34 tracked files modified and 148 untracked entries. No reset, clean, branch switch, force push, database reset, external provisioning or secret-value inspection was performed. Existing V6–V18 reports, catalogue research and application changes remain in place.

## Architecture observed

- Frontend: React 19, TypeScript, Vite 8, React Router, Atlas component/CSS layers, responsive workspace and public routes.
- Backend: Express 5, TypeScript, Drizzle ORM, `pg`, server-side PostgreSQL sessions, CSRF and Origin checks, Helmet, rate limiting and SSE Copilot routes.
- Database: PostgreSQL migrations `0001` through `0035`; current local shared resources are loopback-only API `127.0.0.1:3001` and PostgreSQL `127.0.0.1:55433`.
- Production serving: Express serves `dist` and API routes on one origin. V16 evidence verified `/api/health`, authenticated browser flows, 143 server tests and 15-route axe results in isolated environments.
- Integrations: OpenAI, Resend, Neon/pgvector and Render credentials are not available in this environment. Providers expose explicit unavailable states rather than fabricated responses.
- Deployment configuration: `render.yaml` declares a free, credential-free service; the V19 hardening adds a compiled-server path so runtime does not depend on the `tsx` development runner.

## Existing functionality inventory

The source contains public site and documentation routes, authentication/account recovery, student discovery and comparison, scholarships, Pathfinder, applications, deadlines, tests, budget, research, CV/document/writing flows, Copilot, data lifecycle and reviewer/admin governance modules. There are 32 server test files and 35 SQL migrations.

## Known risks and blockers

1. Public Render/Neon deployment cannot be independently created or verified from this account because provider connectors and credentials are unavailable here.
2. Live OpenAI, Resend, OCR-in-deployment and semantic pgvector evidence remain externally gated.
3. V16 mobile Lighthouse performance was below the requested target and initial JavaScript bundles exceeded the Vite advisory threshold.
4. The pre-existing dirty worktree requires owner review before merging or deploying any V19 changes.

## V19 local action taken

The production path now compiles the Express and database TypeScript into `server-dist`, copies SQL migrations into that runtime tree, and uses compiled Node entrypoints for Render and container startup. Build dependencies are explicitly included during the Render build phase. This is additive and preserves the existing `tsx` development commands.

## External actions not taken

No GitHub, Vercel, Render or Neon connector was used; no deployment URL, provider resource, paid service, credential, email, AI call or public database was created.
