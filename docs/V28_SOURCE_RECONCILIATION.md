# ProofPath AI V28 source reconciliation

**Audit date:** 12 December 2026 (Asia/Dhaka)
**Repository:** `fahim1252375-maker/proofpath-ai-next-v19`
**Feature branch:** `codex/v28-ultimate-completion-20261212`
**Merge base:** `19cf240d257324a29e3092cc2529ab0d39c2598f` (merged PR #9)
**Target:** `codex/v9-completion-20261208`

## Source of truth

GitHub PR #9 is merged. The new V28 worktree was created from the exact target-branch merge commit `19cf240d257324a29e3092cc2529ab0d39c2598f`; it tracks the target and began with a clean worktree. The earlier V27 checkout contains preserved untracked files and research artifacts; it was not used as an editable source and was not cleaned or overwritten.

The application source of truth is the merged GitHub branch. The original 44-file research handoff is present at `catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip`; its adjacent SHA-256 sidecar passes with hash `1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec`. The repository also contains a separate derivative V21 reconstructed evidence ZIP with hash `99fc9297914cce937d00d47b9b788a3636794e3bded895a042b2aab075f9b425`; do not confuse it with or substitute it for the authoritative 44-file archive.

## Architecture and coverage observed

- Client: React 19, Vite 8, TypeScript, React Router.
- Server: Express 5, TypeScript, PostgreSQL, Drizzle, HTTP-only sessions, CSRF and role checks.
- Current local source: 37 ordered SQL migrations, 45 server test files, catalogue/research governance, full-text retrieval, authenticated read-only MCP, Cloudflare/OpenAI adapters, account email adapter, CRM foundations and a 16-stage persisted Pathfinder.
- Project contains public catalogue, student and admin workspaces, discovery, document and application planning, commercial inquiry/CRM, investor-readiness and operational documentation.
- No second frontend, database, or Framer site was introduced. The connected Framer account returned no ProofPath project.

## Branch versus connected services

Read-only Render inspection found service `proofpath-atlas-staging-onma` attached to `codex/v9-completion-20261208`, with auto-deploy off. Its observed live deployment was `dep-dce311utlv9c73dgjh8g`, commit `d0aefcd4bf42c4327f32f4d9440c7cbf1c05a68e`, which predates the V26/V27 source. The service therefore does not prove this source is deployed. No Render configuration or deployment was changed.

Read-only Neon inspection found a V17 database and a `schema_migrations` ledger through `0035_persistent_ingestion_staging.sql`. Local source has migrations `0036_cloudflare_ai_usage_and_free_quota.sql` and `0037_commercial_crm_pilot_foundations.sql` pending on that connected database. The local disposable test database is separate and already has all 37 migrations. No shared database writes or migrations were run.

## Protected materials and scope limits

The authoritative archive's checksum and embedded 44-file manifest were verified. This supersedes the stale statement in an earlier V27 limitation report that the original archive was missing; the tracked V23 handoff path is present and independently verifies. The read-only ingestion preview regenerated normalized JSON/CSV into a new V28 artifact directory with 30/25/16 records, 52 unresolved items and 161 quality findings; its output explicitly records no database write, import or publication. The previous V27 checkout's `.codex/`, research evidence and release artifacts remain untouched. No credentials were read or copied. The existing V26 handoff ZIP was retained as found; no earlier release ZIP or checksum was overwritten.

This document reports repository and connected-service observations; it does not certify the truth of candidate claims or approval/publication status. Exact research totals and unresolved controls are in [V28 research integrity](V28_RESEARCH_INTEGRITY.md). Live service evidence and owner gates are in [V28 service readiness](V28_SERVICE_READINESS.md).
