# Database Migration Report

- Latest migration in the repository: `0068_development_private_filesystem_storage.sql` (68 migrations total).
- Fresh replay of migrations 0001–0068 passed on disposable local PostgreSQL 17.6. A second migration run was a no-op.
- Upgrade rehearsal from migration 0067 to 0068 passed; repeat upgrade was idempotent. Verified development-only filesystem constraints on both document tables and the provider field on the deletion queue.
- The Pathfinder browser flow used a newly created disposable `proofpath_test_pathfinder_browser` database; all 68 migrations applied locally, and the database was removed with the disposable container after verification.
- Other local-only databases used for rehearsals: `proofpath_test`, `proofpath_upgrade66`, `proofpath_restore_test`, `proofpath_test_agency_crm`, and `proofpath_test_institution_ops`.
- No migration SQL was edited in this branch; no shared Neon database was accessed, migrated, or written.
- Render startup runs `npm run db:migrate:compiled` before the server. This must not be enabled until the owner proves the effective connection targets an isolated staging branch and approves the exact deployment commit.
