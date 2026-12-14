# V38 Backend Operations Runbook

This runbook describes local preparation. It does not imply production deployment, schedule configuration, or a successful backup of shared infrastructure.

## Migration procedure

1. Take and verify an approved database backup through the production owner/operator process.
2. Confirm target identity without printing its connection string; production writes are outside this V38 task.
3. Review every unapplied SQL file and test with a disposable PostgreSQL database.
4. Apply `npm run db:migrate` from the backend environment using the deployment secret manager.
5. Query `schema_migrations` and compare to the repository migration list; run the migration command again to verify no-op.
6. Check API health/readiness and worker queue counts before enabling any external integration.

V38 migrations are numbered 0058–0066. They are additive; migrations 0001–0057 were not rewritten.

## Local disposable migration rehearsal

Set `DATABASE_URL` to the disposable local PostgreSQL only, then run `npm run db:migrate` twice. The second invocation must print no “Applied migration” lines. Never place a shared Neon URL in this command. A separate full fresh replay is required before release; the V38 test database started from the existing local migration state and received migrations 0058–0066.

## Workers and scheduled operations

Available local commands:

```sh
npx tsx server/scripts/generate-user-alerts.ts
npx tsx server/scripts/process-document-scans.ts
npx tsx server/scripts/process-document-object-deletions.ts
npx tsx server/scripts/expire-payment-sessions.ts
```

Use a durable scheduler with one-off bounded executions and non-overlapping locks for these commands. Alert generation is already idempotent. Scan/deletion workers use DB leases and `SKIP LOCKED`; payment expiry is safe to rerun. Review worker logs and DB counts for failure states. No production schedule was created or verified. Retention runs are dry-run only. Source freshness is review/alert work, not automatic publication.

Do not schedule payment expiry, object deletion or scan workers until required local schema and configuration are deployed. Keep scanner and object storage flags disabled until their providers are verified.

## Health and monitoring

- `GET /api/health` checks database connectivity.
- `GET /api/health/readiness` and admin integration readiness report configuration; they do not prove provider delivery/availability.
- `GET /api/admin/document-scans` gives queue counts and bounded scan metadata.
- `GET /api/admin/billing` gives ledger state, not settlement confirmation.
- Standard logs avoid document contents, callback bodies, OAuth tokens and secret values. Workers log status/attempt but not object keys.

Production should add alerts for repeated database errors, aged `running` leases, terminal scan/deletion failures, expired payments, outbox backlogs, and provider errors. Thresholds and destinations require owner/operator selection; none are configured here.

## Backup and restore

Use the managed PostgreSQL provider's approved encrypted backup/PITR capability for shared environments. For a disposable local database only, use `pg_dump --format=custom --no-owner --file=<private-path> "$DATABASE_URL"`, create a new empty disposable database, restore with `pg_restore --no-owner --dbname="$RESTORE_DATABASE_URL" <private-path>`, then verify schema migration head, row counts for synthetic fixtures and application health. Protect backup files with restrictive filesystem permissions and delete them according to local policy.

No production backup, restore, PITR or recovery-time objective was tested in V38. Do not claim backup coverage until the owner verifies provider configuration and performs a restore rehearsal with approved data.

## Rollback and recovery

Do not edit or reverse old migration files. For application rollback, use a previously approved release artifact and preserve additive columns/tables until a reviewed forward-fix is prepared. Restore from an approved backup only under the database owner's incident process. Do not drop the new tables as a routine rollback; payment/audit/document lifecycle rows may be needed for recovery.
