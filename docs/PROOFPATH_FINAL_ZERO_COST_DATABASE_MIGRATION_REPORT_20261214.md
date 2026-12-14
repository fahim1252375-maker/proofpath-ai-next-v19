# Database Migration Report

Date: 2026-12-14 (Asia/Dhaka)<br>
Branch: `codex/proofpath-final-launch-readiness-20261214`<br>
Implementation commits: `f1e4cec1fe6fa6080bfcd9d85cd3561544a35d85`, `43f7ee14d522e61e804f37e3c5530a144aa5c42d`<br>
Base: `5eee57e53183fae55c62e2997b10a355afe0ac3a`

Migration 0068 is `server/db/migrations/0068_development_private_filesystem_storage.sql`. It allows `filesystem` alongside `postgres` and `s3` for document and document-version storage, retains the invariant that external-object rows have an object key and no inline content, adds provider to deletion jobs (existing jobs default to `s3`), and updates deletion queuing. It does not delete or rewrite research/catalogue records.

- Fresh disposable PostgreSQL: migrations 0001–0068 applied.
- Upgrade rehearsal: 0001–0067 already applied; only migration 0068 applied; final ledger 68.
- Idempotency: second migration run applied zero.
- Backup restore: exact migration-name set restored and verified at 68.
- Full server tests: 303 passed, 2 skipped.

All database work used task-owned local containers bound to loopback. No Neon or Render database was migrated or modified. Render's configured start command runs migrations automatically, making verified staging DB isolation a prerequisite to any deployment.
