# Operations Report

Date: 2026-12-14 (Asia/Dhaka)

- Container image builds with Tesseract English and Poppler; synthetic screenshot OCR succeeded under the non-root app user.
- Local disposable PostgreSQL migration replay: 67 migrations applied once, zero applied on the second run.
- Custom-format backup and restore into a new disposable DB passed; restored ledger count 67 and all 3 calendar tables verified.
- Backup rehearsal SHA-256: `2096079b3f63cb248040ff0f4ec83dc6bc22f59d4296411770e0de277d03edea`. File is outside the repository and must not be treated as a production backup.
- Render staging service exists, but the configured `DATABASE_URL` target/isolation could not be verified using available read-only metadata. Its startup command applies migrations. No configuration change or deployment was made.
- Before staging: owner should provide or confirm a distinct staging Neon branch/URL and explicitly authorize migration/deployment. Never use the shared production branch for rehearsal.


## Verification status

- **Implemented:** Disposable migration and backup/restore rehearsal completed locally.
- **Locally tested:** 67 migrations, replay no-op, 67 restored ledger rows and 3 tables PASS.
- **Authenticated browser tested:** Local browser QA PASS; no hosted operation performed.
- **Provider sandbox tested:** No live provider test.
- **Staging verified:** Not verified; staging DB target/isolation unknown.
- **Production verified:** Not performed.
- **Blocked:** Owner must confirm separate staging database before any migration-running deploy.
