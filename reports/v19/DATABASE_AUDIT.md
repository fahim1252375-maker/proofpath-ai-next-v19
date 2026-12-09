# V19 Database Audit

Status date: 2026-12-09 (Asia/Dhaka)

## PASS

- PostgreSQL access uses `pg` and Drizzle with parameterized tagged SQL.
- The checkout contains 35 additive migrations (`0001`–`0035`).
- Migration startup uses a PostgreSQL advisory lock and records applied filenames in `schema_migrations`.
- A fresh disposable PostgreSQL cluster on loopback port 55541 applied all 35 migrations successfully.
- No shared PostgreSQL resource was used for the rehearsal and no database dump was imported into shared infrastructure.

## Findings

- The application uses a bounded `pg` pool (`max: 10`, idle timeout 30 seconds).
- Health/readiness endpoints execute a database `SELECT 1` and report unavailable state without exposing credentials.
- Migration 0035 adds review-first ingestion staging; publication remains a separate governed action.

## BLOCKED / NOT RUN

- Neon staging, remote pooling, provider backups and production migration rehearsal require the owner’s linked Neon/Render account.
- No production database migration was attempted.
