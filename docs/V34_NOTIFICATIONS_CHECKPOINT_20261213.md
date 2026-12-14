# V34 Notifications Checkpoint — 13 December 2026

## Implemented locally

- The authenticated `POST /api/intelligence/alerts/run` endpoint and the maintenance worker now call the same `generateUserAlerts` function.
- Each user's generation runs in one PostgreSQL transaction and creates private in-app notifications only. A failure rolls back that user's batch so a later scheduled run can retry safely.
- The worker, `server/scripts/generate-user-alerts.ts`, takes a PostgreSQL advisory lock to prevent overlap, scans accounts in bounded batches, isolates failures by account, and logs aggregate counts/error codes without student IDs or message content.
- Existing preferences control deadline reminders, published scholarship deadlines, and stale official-source alerts. Reminder days are respected. Alert creation uses stable unique keys and `ON CONFLICT DO NOTHING`.
- The worker can scan all accounts when run without arguments. `--user-id <uuid>` scopes a local or operational run to one known account. A five-per-minute limit protects the interactive trigger.
- Package command: `npm run maintenance:generate-user-alerts`.

## Verification

- `server/test/automatic-alerts.integration.test.ts`: passed against the disposable PostgreSQL database.
- The test exercised a real child-process run of the CLI, a suppressed run under disabled preferences, a run skipped under an active advisory lock, creation of the expected two account-scoped deadline alerts, zero duplicates on repeat, account isolation, and denial of unauthenticated reads.
- No migration was needed. No shared Neon database, Render service, production account, email provider, or external scheduler was accessed.

## Limits and owner action

The worker is executable but no timer or hosted scheduler is configured. After local review, an owner can schedule the command in an approved deployment environment and provide its existing database configuration through that platform; doing so was not authorized here. The worker currently generates deadline, scholarship-deadline, and source-freshness alerts. Cycle-reopening and eligibility-change preferences exist in the schema but have no generators yet. Email and push delivery remain disabled; this implementation does not claim delivery or provider configuration.
