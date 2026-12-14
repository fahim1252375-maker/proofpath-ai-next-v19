# V34 Institution Operations Checkpoint — 2026-12-13

## Implemented locally

- Added migration `0048_workspace_institution_operations.sql` for private workspace programme records, enquiries, and internal admissions status.
- Added institution-only database guards and composite workspace/programme and workspace/enquiry constraints. Tuition amount and currency must be paired. Every programme row is constrained to `institution_entered_unverified`.
- Added authenticated, CSRF-protected, rate-limited API routes for summary, staff operations, programme lifecycle, enquiry/contact-preference updates, and internal admissions tracking.
- Mutations run in transactions and record workspace audit events. Owner, manager, and counsellor roles can use individual records; analysts receive counts only; students and nonmembers cannot see staff records.
- Added the workspace interface for private programme entry, enquiry intake, internal stages, and aggregate reporting. It explicitly states that ProofPath sends no messages, does not submit external applications, does not verify entered programme details, and does not publish these records.
- Added owner/Student browser smoke and a Vitest integration suite.

## Local verification

- Fresh loopback-only PostgreSQL 17.6 database: migrations `0001`–`0048` applied successfully; a second migration run was a no-op at 48 entries.
- Focused integration suite: 2 tests passed. It covers authentication, institution type, role access, analyst aggregation, student denial, tuition pairs including zero, HTTPS source sanitization, programme/enquiry/admissions lifecycle, transition enforcement, composite cross-workspace references, audit events, and unchanged public catalogue counts.
- Full automated suite: 61 files, 243 tests passed.
- `npm run build`: passed. Existing Vite advisory remains for the 742.28 kB `three.module` chunk.
- Browser smoke: 7 check groups passed using separate authenticated owner and Student sessions. Axe reported 0 tagged violations; widths 360, 390, 768, 1024, 1280, and 1440 had no horizontal overflow; no browser runtime errors; synthetic user/workspace/programme/enquiry/application cleanup reported zero residuals.
- Browser evidence: `artifacts/v34/browser-institution-operations-20261213-f/`.

## Limits and release boundary

- These records are isolated institution-entered workspace data. They are not a verified public catalogue feed and no catalogue rows were added or modified.
- No outbound email, SMS, calendar sync, external application submission, admission verification, or notification delivery is implemented by this increment.
- The migration and tests ran only against a disposable local database. No shared Neon, Render, production data, research archive, or deployment was touched. No commit or push was made.
