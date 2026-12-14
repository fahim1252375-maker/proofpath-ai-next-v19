# Local Database Backup and Restore Runbook

**Development use only.** The scripts deliberately accept only loopback PostgreSQL URLs, trust authentication without a password in the URL, and the named disposable databases `proofpath_test`, `proofpath_upgrade66`, and `proofpath_restore_test`. They refuse remote hosts and other database names. They do not operate against Neon, Render, staging, or production.

The backup and checksum are stored under the operating system temporary directory in `proofpath-local-backups`; they are outside the repository and release archives.

```sh
DATABASE_URL=postgresql://proofpath_test@127.0.0.1:55455/proofpath_test npm run backup:local
npm run backup:verify:local -- "/path/from/backup-output.dump"
DATABASE_URL=postgresql://proofpath_test@127.0.0.1:55455/proofpath_restore_test npm run restore:local -- "/path/from/backup-output.dump"
```

Restore is single-transaction, verifies the sidecar SHA-256 and archive readability first, then compares every restored migration name with the SQL migrations in the current source tree. It does not drop or clean target objects; use a newly created empty disposable `proofpath_restore_test` database. A non-empty target should fail on conflicts and roll back. Restore only synthetic local test data.

## Verified in this worktree

- Historical `proofpath_test` backup (67-migration source): 604,085 bytes; SHA-256 `380e94871af360ae8b33e174d522d0a53f5d3b6e20cc802782b5fb20e8409c62`.
- Historical checksum, archive listing, and restore into a new local `proofpath_restore_test`: PASS with 67 migration entries.
- Current source requires the restore ledger to match all 68 SQL migration names. A new 68-migration local rehearsal is recorded in `PROOFPATH_FINAL_ZERO_COST_BACKUP_AND_RECOVERY_REPORT_20261214.md`.

This rehearsal proves the local tooling path only. It is not a production backup, retention guarantee, or Neon/Render restore test. Production backup and recovery require a separate owner-approved snapshot/PITR and restore rehearsal.
