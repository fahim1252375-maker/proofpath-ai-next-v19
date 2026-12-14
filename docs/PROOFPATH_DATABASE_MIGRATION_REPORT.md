# ProofPath AI Database and Migration Report

Date: 2026-12-14 (Asia/Dhaka)
Branch: `codex/proofpath-final-zero-cost-readiness`
Base SHA: `0ddf314c7517405bee430b55fd8f6193c30a7f3c`
Implementation commit: `7e92f2ad3aae084a276f482ad50719ff81b67070`
PR: [#19 draft](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/19)

## Migration set

The repository contains migrations `0001`–`0067`. This branch adds no schema migration. It refactors the runner so each migration SQL and its ledger row commit together, with advisory lock handling and a testable pool/directory boundary.

## Disposable local PostgreSQL results

- Fresh migration replay: `0001`–`0067` applied successfully; a repeat applied zero.
- Upgrade rehearsal on a fresh loopback `proofpath_upgrade66` database: 66-row starting ledger; applied only `0067_calendar_oauth_connections.sql`; second run applied zero; final ledger 67; all three calendar tables verified.
- Migration runner integration tests cover failure rollback, corrected retry, and repeat no-op.
- Local custom-format backup: 604,085 bytes, SHA-256 `380e94871af360ae8b33e174d522d0a53f5d3b6e20cc802782b5fb20e8409c62`. Archive listing and checksum matched. Restore into fresh disposable `proofpath_restore_test` succeeded and verified 67 migration rows.
- Dump and checksum were stored in the operating-system temporary directory, outside the repository. Runbook: [LOCAL_BACKUP_RESTORE.md](LOCAL_BACKUP_RESTORE.md).

An initial rehearsal attempt without `DATABASE_URL` failed at startup; another reuse of an already-upgraded test DB failed its deliberate 66-row precondition. The explicitly disposable DB was recreated and the clean 0066→0067 rehearsal passed. No production or shared database was accessed or modified.
