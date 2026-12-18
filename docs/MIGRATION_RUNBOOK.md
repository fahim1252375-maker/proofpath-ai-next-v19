# Database Migration Runbook

## Source of truth

Numbered SQL files under `server/db/migrations/` are the schema change source of truth. Files 0001–0069 are the previously merged migration history and are preserved. This release branch adds 0070–0075. Do not edit an already-applied migration to correct behavior; add a new reviewed forward migration.

`server/db/migrate.ts` obtains advisory lock `7420182601`, creates `schema_migrations` if needed, reads SQL files in sorted filename order, and applies each unapplied file plus its ledger entry in one transaction. A failed file is rolled back; prior completed migrations remain committed and are skipped on rerun.

## Required local rehearsal

Use a disposable PostgreSQL database on loopback. Never use the shared development Docker database, Neon staging or production for test writes.

```sh
DATABASE_URL=postgresql://<local-user>:<local-password>@127.0.0.1:<port>/<disposable-db> npm run db:migrate
DATABASE_URL=postgresql://<local-user>:<local-password>@127.0.0.1:<port>/<disposable-db> npm run test:server -- --reporter=dot
```

The production build also compiles the migration runner and copies SQL files into `server-dist`. Validate that path with `npm run build` before a Render release.

## Staging state observed on 2026-12-18

- Neon project: `proofpath-ai-v19-staging`
- Branch: `v19-staging`
- Database: `proofpath_ai_v19`
- Applied ledger head: `0069_catalogue_source_review_snapshots.sql`
- Pending in this release: `0070_student_profile_personalization.sql` through `0075_admin_account_lifecycle.sql`
- Current Render startup: compiled migration runner executes before the server starts.

The owner previously confirmed the Render `DATABASE_URL` target. The connection string was not retrieved or displayed. The Render environment key list contains `DATABASE_URL` but does not expose its value.

## Migration review summary

| Migration | Change | Data-loss review |
| --- | --- | --- |
| 0070 | Adds bounded student profile text fields | Defaults existing rows to empty text; no row deletion. |
| 0071 | Adds study pathways and pathway links for milestones | New table; nullable relationship for existing milestones. |
| 0072 | Adds application relationships, archive time, constraints and indexes | Relaxes `opportunity_id` nullability; adds nullable references and `NOT VALID` owner FKs. No table drop. |
| 0073 | Adds private student opportunities, comparisons and same-owner links | New tables; expands the application target constraint. No catalogue publication. |
| 0074 | Adds account-scoped task links, append-only events and recent-access rows | New tables/columns and indexes; no deletion of application data. |
| 0075 | Adds `users.account_status` with default `active` and an index | Existing accounts remain active; no account deletion. |

The migration set was rehearsed against an isolated disposable PostgreSQL database with migrations 0001–0075. The complete server test suite exercises this schema. The staging ledger remains at 0069 until a successful authorized staging deployment.

## Recovery

The staging Neon project reported a six-hour history window; no manual snapshot was listed during the release check. Capture the pre-migration timestamp, then keep deploy and verification within that history window. Neon Instant Restore can recover the branch to a point in time, but it overwrites all databases on that branch and interrupts connections. The Neon service also preserves a backup branch after restore. Use restore only as an owner-approved incident action after verifying the exact project, branch, timestamp and recovery plan.

For application-only issues, redeploy the prior application commit first. These migrations are additive and the previous application can continue with the added columns/tables. Do not reverse them using ad hoc `DROP` SQL. After any recovery, re-read `schema_migrations`, verify the intended database and re-run health/readiness checks.
