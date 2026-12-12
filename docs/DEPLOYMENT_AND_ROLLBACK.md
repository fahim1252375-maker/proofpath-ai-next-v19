# Deployment and Rollback Notes

No Render action or shared Neon change was performed during this local V30 work. The active local feature branch must be reviewed and tested before any remote publication or deployment.

## Local verification boundary

The disposable PostgreSQL instance was bound to loopback, used only for local migration and synthetic browser/server tests, and has no persistent volume. The fresh rehearsal includes migrations 0038 and 0039. The application was run against loopback with synthetic environment values. Do not reuse that database URL or local test values outside this rehearsal.

## Future deployment gate

1. Review the branch diff, new docs and migration list; verify no secrets, research decisions or catalogue publication records were added.
2. Run CI-equivalent dependency, type, build, migration, server, browser, accessibility and audit checks.
3. Obtain separate owner approval for GitHub publication, staging deployment and any shared database migration.
4. Confirm the exact merge/deploy commit and take a database backup/snapshot before migrations.
5. Deploy to staging first. Verify health/readiness, authentication/RBAC, published-only catalogue, provider-disabled behavior and error logs.
6. Roll back application to the exact prior deploy if health or security checks fail. Do not roll back a database migration by destructive SQL; use a reviewed forward fix or restore only under an approved recovery plan.
