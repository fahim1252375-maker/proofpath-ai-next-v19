# Phase 2G security and production review

## Scope and results

- Starting security controls were reviewed in the canonical Phase 2F archive: password hashing, opaque session handling, secure-cookie production default, CSRF-protected mutations, same-origin/CORS controls, rate limiting, admin guards, ownership-scoped personal-data routes, validated inputs, parameterized SQL, and a non-root production container are present in the supplied source/report.
- Phase 2G adds aggregate, read-only data-quality queries to the already authenticated and administrator-guarded `/api/admin/catalogue/dashboard` endpoint. Query data is limited to catalogue status, source metadata and aggregate counts; no user-owned workspace content or secrets are returned.
- Added a `pg.Pool` idle-client `error` listener that logs only a safe error code/name. An otherwise unhandled client event had terminated the API when PostgreSQL restarted; the final container test shows the API process remains alive and its health route recovers after the database returns.
- No migration was needed: the new overview uses existing status, deadline, country, import-row, source and field-evidence tables. Existing indexes support the public country/status lookups, scholarship deadlines and source review schedule. No new index was added without query evidence.
- Full `npm audit --audit-level=moderate`: **0 vulnerabilities**. Production-only audit: **0 vulnerabilities**.
- No `.env`, API key or credential is included in the release archive. The source register notes that an API key would be needed for College Scorecard API access; none was acquired or placed in frontend code.

## Container/runtime checks

- Production Dockerfile uses Node 22, runs `npm run build`, installs the Playwright headless shell, runs as user `node`, and defines an HTTP health check.
- The Compose production configuration keeps PostgreSQL off the public host port and persists its data in a named volume; it sets secure cookies. Both AMD64 and ARM64 production images built. The AMD64 image passed health, app restart, database restart and volume persistence checks against disposable resources; see `PHASE2G_TEST_REPORT.md`.
- No live deployment, public domain/TLS configuration, backup restoration, external penetration test, secret rotation, or production-database migration was performed. No production records were imported or changed.

## Review findings and limits

- Vite retains the existing warning that the OrbitalAtlas JavaScript chunk is larger than 500 kB after minification; this is a performance warning, not a security vulnerability.
- No automated code-scanning/SAST service was available. `npm audit` covers known dependency advisories only, not application logic or the built OS packages.
- Migration safety on an existing non-empty production database should still be exercised against a backup/staging copy before a production release. Phase 2G adds no migration.
