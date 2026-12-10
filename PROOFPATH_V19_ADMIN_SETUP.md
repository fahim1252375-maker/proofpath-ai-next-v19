# ProofPath AI V19 — Admin Setup

The existing `npm run admin:bootstrap:owner` command is the only supported first-admin path. It requires `ADMIN_BOOTSTRAP_OWNER_EMAIL`, `ADMIN_BOOTSTRAP_CONFIRM=PROOFPATH-V19-ONE-TIME`, and a secure `DATABASE_URL` for the intended staging database.

Before execution, the owner must verify the email through the real Brevo-delivered link. The command then asserts `current_database()=proofpath_ai_v19`, requires zero existing administrators, locks the exact owner row, requires `email_verified_at IS NOT NULL` and `role='student'`, promotes only that row, writes `admin.bootstrap`, verifies exactly one administrator and commits atomically.

Current read-only Neon evidence:

- Database: `proofpath_ai_v19`
- PostgreSQL: 17.12
- Migrations: 35, latest `0035_persistent_ingestion_staging.sql`
- Current aggregate: 3 students, 0 administrators (the count changed from the earlier supplied audit; no write was performed by this execution)
- Owner account: student, email not verified

The bootstrap command was not executed. Do not manually update the database or expose a public promotion endpoint.
