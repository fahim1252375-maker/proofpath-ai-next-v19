# Backup and Recovery Report

Date: 2026-12-14 (Asia/Dhaka)<br>
Branch: `codex/proofpath-final-launch-readiness-20261214`
Implementation commits: `f1e4cec1fe6fa6080bfcd9d85cd3561544a35d85`, `43f7ee14d522e61e804f37e3c5530a144aa5c42d`<br>

## Current disposable rehearsal

- Source: fresh task-owned PostgreSQL container, loopback port 55445, database `proofpath_test`.
- Migrations: 0001–0068 applied.
- Custom-format archive: 585,049 bytes in the OS temporary directory.
- SHA-256: `6cc9f28d36f8703b941d0ba49dbe940cb251609cb21b49b62a87d7cf4e13121f`.
- Archive listing and sidecar checksum verified.
- Restored transactionally into fresh disposable `proofpath_restore_test`; every migration name matched the 68 SQL files in this source tree.

The backup and restored database contain a synthetic, freshly migrated schema only. They are not production backups. Existing local tools reject non-loopback hosts and unapproved database names. No Neon/Render snapshot was created, and no hosted recovery point or RPO/RTO is claimed. Render/Neon production backup and rollback must be verified by the owner/operator before any deployment.
