# Deployment and Rollback Notes

No Render action or shared Neon change was performed during this local V30 work. The active local feature branch must be reviewed and tested before any remote publication or deployment.

## Local verification boundary

The disposable PostgreSQL instance was bound to loopback, used only for local migration and synthetic browser/server tests, and had no persistent volume. The fresh rehearsal applied migrations 0001–0039 and passed two additional no-op reruns; final checks found 39 migration rows and zero test users, workspaces, synthetic catalogue rows or synthetic private notes. The application was run against loopback with synthetic environment values. Do not reuse that database URL or local test values outside this rehearsal.

## Future deployment gate

1. Review the branch diff, new docs and migration list; verify no secrets, research decisions or catalogue publication records were added. The historical V30 archive uses a different `0038`/`0039` schema. Do not apply both migration lineages; inspect the target database migration ledger and use only the selected branch's matching migration set.
2. Run CI-equivalent dependency, type, build, migration, server, browser, accessibility and audit checks.
3. Obtain separate owner approval for GitHub publication, staging deployment and any shared database migration.
4. Confirm the exact merge/deploy commit and take a database backup/snapshot before migrations.
5. Deploy to staging first. Verify health/readiness, authentication/RBAC, published-only catalogue, provider-disabled behavior and error logs.
6. Roll back application to the exact prior deploy if health or security checks fail. Do not roll back a database migration by destructive SQL; use a reviewed forward fix or restore only under an approved recovery plan.
