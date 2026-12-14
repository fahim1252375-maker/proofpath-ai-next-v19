# Backup and Recovery Report

- Local disposable PostgreSQL backup rehearsal passed: dump size 596,361 bytes; SHA-256 `fe4952d545967360af911bd9fcec51bde2b7025620b49029936daa523d3dece8`.
- Archive/checksum verification passed. Restore into a new disposable database passed and reported 68 migrations.
- This proves the local backup and restore scripts can complete against this disposable fixture. It does not prove a hosted backup, Neon point-in-time recovery, Render disk recovery, or business-continuity RTO/RPO.
- No shared database was read or changed. Local Docker/PostgreSQL fixtures were disposable and removed after QA.
- Before staging migration, owner must verify a fresh staging backup and demonstrate a restore/rollback procedure on the isolated staging branch; production backup/restore must be separately planned and approved.
