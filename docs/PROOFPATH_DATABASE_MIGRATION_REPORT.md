# Database Migration Report

Date: 2026-12-14 (Asia/Dhaka)

Migration `0067_calendar_oauth_connections.sql` creates:

- `calendar_oauth_states`: expiring state hash, user/session binding, encrypted PKCE verifier, and consumed timestamp.
- `calendar_connections`: per-user/provider encrypted OAuth tokens, granted scopes, expiration and timestamps.
- `calendar_task_event_links`: user/provider/task mapping with a composite ownership foreign key to `pathfinder_tasks`.

The matching Drizzle schema declarations were added. Migration ledger count after applying migrations 0001–0067: 67. A second migration run applied zero additional migrations. Tests and schema verification ran on disposable local PostgreSQL only.

A custom-format dump of the local integration database restored into a newly created disposable database. The restored database contained 67 migration ledger entries and all 3 calendar tables. Dump SHA-256: `2096079b3f63cb248040ff0f4ec83dc6bc22f59d4296411770e0de277d03edea`. Temporary dump is outside the repository at `/tmp/proofpath-v41-v45-rehearsal.dump` and is not part of release contents.

No migration was run against Neon, Render, staging, or production.


## Verification status

- **Implemented:** Migration 0067 and matching Drizzle schema implemented.
- **Locally tested:** Migrations 0001–0067 replay/no-op and dump restore PASS on disposable PostgreSQL.
- **Authenticated browser tested:** Browser routes exercised locally; no shared database touched.
- **Provider sandbox tested:** Not applicable; no provider sandbox.
- **Staging verified:** Not verified.
- **Production verified:** Not performed.
- **Blocked:** Hosted schema application awaits confirmed isolated staging and owner approval.
