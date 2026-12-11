# ProofPath AI V22 — Database Report

## Schema and migration status

- The source contains 35 migration files, from `0001_initial.sql` through `0035_persistent_ingestion_staging.sql`.
- No migration SQL changed in V22; the migration diff is empty.
- The application startup remains `npm run db:migrate:compiled && npm run start:compiled` on Render.

## Disposable PostgreSQL verification

V22 created a new local container named `proofpath-v22-validation-20261211` on loopback. It was not connected to Neon or Render data.

- Fresh migration run applied all 35 migrations successfully.
- Migration replay completed without applying duplicates; the ledger remained at 35.
- A `BEGIN` / create table / insert / `ROLLBACK` probe confirmed the table and row did not persist. `schema_migrations` remained at 35.
- The complete server suite passed: 34 test files / 154 tests.
- The local compiled app health endpoint confirmed a database connection. Synthetic browser signup/login used only this disposable database.

The temporary V22 container and app process are stopped after verification. No command targeted existing local databases or the shared Neon branch.

## Data state and release boundary

The live catalogue was previously observed returning empty public arrays. No catalogue record was added, updated, imported, approved or published in V22. No administrator bootstrap or account reset was run. The exact approved import batch remains unavailable because source review is incomplete; see the [research report](FINAL_RESEARCH_REPORT.md).
