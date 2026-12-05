# ProofPath AI Next — implementation audit

## Project and design

This is an independent source copy extracted from the user-provided Phase 2 archive. The existing `proofpath-ai` repository was not modified. The product direction is ProofPath Orbital Intelligence: an original evidence-led student research workspace with a dark academic interface, lime actions and an interactive orbital globe. It does not copy Eventide branding or page composition.

The homepage hero now uses a lazy-loaded Three.js WebGL scene with a CSS fallback, reduced-motion handling and pause behavior when off screen. The globe is conceptual artwork, not a geographic dataset or a map of live university records.

## Implemented and verified

- React, Vite and TypeScript frontend with public, authentication and protected workspace routes.
- PostgreSQL/Drizzle backend with numbered additive migrations. Migrations through `0019_cv_studio.sql` are applied to the configured local database.
- Registration and login, password hashing, session cookies, CSRF checks, account-scoped profile/workspace APIs, data export and account deletion.
- Opportunity submission and source-review workflow. Unreviewed records stay out of public search.
- Private saved opportunities, applications, tasks, guided Copilot conversations, notifications and a four-item Compare Lab.
- Separate universities, academic programs, admission requirements, source records and field-level evidence tables.
- Public university and program search/detail APIs and workspace pages. Search, country, subject, degree and institution filters use only published records. Detail views show source links, evidence and verification labels.
- Admin catalogue queue for university/program review. Submission is unpublished by default; publish/reject/needs-changes decisions require administrator access, CSRF and review notes. Official and secondary sources retain distinct verification labels.
- Separate scholarship model with indexed publication/deadline search, award fields, per-source requirements, field-level evidence and a duplicate check for matching title/organization/country. Public scholarship search omits expired awards. Admin submission supports official or secondary source type and requires review before publication.
- Scholarship finder and detail pages show sourced award facts, requirements, evidence and a reminder to confirm current terms with the awarding organization.
- Separate application portal records link each university/program destination to its source, entry year, status and verification timestamp. Admin program entries can attach a portal URL; public program responses expose it only after review.
- Private test plans for IELTS, TOEFL, PTE, DET, SAT, ACT or another test, with planned dates, target/actual scores, status and study-session milestones. API ownership checks prevent cross-student access.
- Private study budgets with one currency per budget, cost/funding categories, monthly annualization, first-year totals and source links. The planner states that values are estimates and does not convert currencies.
- Private research library for source URLs, organization, evidence type, tags, notes and review status. Records are scoped to their owner and can be updated or removed.
- Private saved discovery filters for keywords, category, country, degree and subject. Saved searches reopen all supported filters. Automatic alerts are not enabled.
- Student Pathfinder saves degree, subject, country, entry year, budget, funding preference, English test details and study mode. It only lists published programs, shows source/review state, compares explicitly supported verified numeric criteria, labels other checks unknown, saves owner-scoped recommendations and can create private research tasks. It does not rank odds or guarantee results.
- Admin requirements editor supports sourced requirements in a program's in-review state, required/optional/recommended/not-applicable/unknown types, values, entry cycle, editing and deletion. Each change resets verification and is recorded in the audit log; published programs must return to review before editing.
- Admin catalogue operations dashboard shows database counts for universities, programs, scholarships, portals, admission requirements, sources, records awaiting review and sources needing verification.
- CSV imports cover universities, programs, admission requirements, scholarships, application portals and source references. The UI provides templates plus field guides with required/optional markers, formats and examples that are formatting guidance only.
- CSV rows are staged with raw and normalized values, server-side validation, reference checks, duplicate candidates and row-level errors. Admins can map columns, preview, dry-run, confirm and opt into individual duplicates. Confirmed records enter review as unpublished and unverified with source/evidence links. Persistent history includes administrator, timestamps, counts, status, row details and downloadable invalid rows. Uploads are limited to 48 KB and 500 rows because the API body limit is 100 KB.
- Admin verification queue supports manual source decisions, notes and next-review scheduling for education and scholarship sources. Official and secondary sources retain distinct labels; no automated scraping or URL check is enabled.
- Published universities, programs and scholarships have an explicit return-to-review path. The previous record plus linked sources, evidence, requirements and portals are snapshotted; the public record becomes unavailable during review. Revisions accept sourced updates only in review, store field-level before/after values and remain unverified until an authorized publication decision. Scholarship records can also be archived.
- Local database currently contains 0 published universities, 0 published programs and 0 published scholarships. No real catalogue records were imported.
- Public contact form with validation, privacy acknowledgement and database persistence. Admin-only inbox supports review, closure and deletion. API responses correctly state that email was not sent.
- Private CV Studio for multiple student CVs: create with a title and starting layout, rename in the editor, duplicate, archive/unarchive, confirm deletion, auto-save, preview, and track last export time. Dashboard completion labels reflect actual presence of a name and visible content, not invented scores.
- CV API: `GET/POST /api/cvs`, `GET/PATCH/DELETE /api/cvs/:id`, `POST /api/cvs/:id/duplicate`, `POST /api/cvs/:id/archive` and `/unarchive`, `GET /api/cvs/profile-import`, `POST /api/cvs/:id/import-profile`, `GET/POST /api/cvs/:id/versions`, `POST /api/cvs/:id/versions/:versionId/restore`, and `POST /api/cvs/:id/export`.
- Structured CV content for optional contact details, education, projects, skill categories, experience, achievements and activities, academic goals, certifications/courses, languages and interests. Sections can be added, hidden, renamed and reordered; records can be added and edited. Work experience and optional contact details are not required.
- Four different templates (Academic, Modern Student, Technical/CS, Scholarship) use distinct starting section hierarchies and document styles. Changing a template preserves the same document content. The live preview is a document-like A4 page and reflects visible sections, order, fields and template styles.
- Profile import offers a review and selection step for profile/contact/education, academic goals, skills, achievements and research-library items. Imports append only, mark copied information as editable, and avoid repeat imports through source references. Existing profile rows remain unchanged. Academic profile fields without study-status evidence are explicitly marked for the student to confirm.
- Actual multi-page PDF download uses the installed Playwright Chromium runtime to print escaped, server-rendered HTML as selectable A4 PDF text (not an editor screenshot). It includes page numbers, professional margins, formatted ISO dates and links only for HTTPS URLs. Export is authenticated, owner-scoped, CSRF-protected, sent with private/no-store cache headers, and updates `last_export_at` only after generation succeeds. A failed browser/render step returns a retryable 503 response without logging CV content.
- Persistent version snapshots store prior document state on meaningful changes with content-hash deduplication. Students can list and preview versions, save named snapshots, and restore a selected version; restoration first snapshots the current state. Duplicated documents start with their own history.
- CV data and version rows are included in account JSON export and cascade-delete with the user. No PDF copy or public share link is stored. Profile-imported sections show their origin, and contact fields copied from the profile are labeled as editable imports.
- Student editor includes automatic save states, an in-flight unsaved-navigation warning, input length validation, section visibility and reorder controls, confirm dialogs for destructive edits, and a browser download retry/error state. Writing assistance is not shown as active because no provider is configured.
- Public contact email and professional GitHub/LinkedIn links. The configured public email is intentional frontend configuration; `.env` remains ignored by Git.
- `npm run build` passes, including frontend and backend TypeScript checks. Vite continues to warn that the separate 552 KB OrbitalAtlas chunk exceeds its 500 KB advisory threshold.
- `npm run test:server -- --reporter=dot` passes: 20 tests, including CV create/edit/delete/duplicate, profile import and repeat-import deduplication, section order/visibility, multiple CVs, version snapshots/restoration, template retention, PDF signature and multi-page output, owner isolation, account export/deletion cascades, plus the existing catalogue and product API coverage.
- CV Studio browser review confirmed the authenticated dashboard empty state at the local preview and no document-wide horizontal overflow at 390 × 844 and 360 × 800. The editor, version modal and all-template visual matrix were not exercised in a browser because doing so would require creating CV data in the signed-in personal student account. The backend suite exercises the related create/edit/import/version/template/PDF journeys. Other existing browser notes below remain accurate.

## Partial or not implemented

- No real university, program, scholarship or admissions dataset is loaded. The catalogue currently has no published institution, program or scholarship records. It intentionally contains no fabricated sample records.
- Bulk import and published-record revision flows are implemented for the supported university, program and scholarship fields. The dedicated requirements editor remains program-focused; there is no university-level requirement editor or scholarship requirement editing UI. Existing requirement edits have audit events, while their prior values are not modeled in the new field-change table.
- Freshness review is manual with dates and notes. There is no scheduled URL checker, completeness scoring workflow or automated verification.
- Import history filters apply to the most recent 20 batches loaded by the page; server pagination is available but the UI does not expose older-page navigation.
- Pathfinder provides deterministic, conservative comparisons; the empty published catalogue means live recommendations are unavailable until source-reviewed data is added. GPA comparisons require the exact grading scale to be recorded in the requirement unit; all unsupported comparisons remain unknown.
- Portfolio, essay workspace, secure document storage, automatic saved-search alerts, full analytics and a broad settings center are not implemented.
- Browser-based editor, version-history and template-by-template visual checks remain incomplete. PDF export failure response is implemented but a forced Chromium failure was not simulated in the integration suite. Local PDF generation depends on a compatible Playwright Chromium browser being installed alongside the server; this environment has that browser cached. No cloud/production browser image is configured or deployed.
- Profile import supports only the information currently held in ProofPath profile, goals, skills, achievements and research-library records. The existing profile schema has no certificates or language proficiency records to import; these sections remain available for manual student entry.
- Copilot is deterministic and guided. No external generative AI provider is configured.
- Contact messages are stored for administrator review; outbound email is not configured.
- Responsive styles and reduced-motion behavior are implemented, but the full requested desktop/tablet/mobile screenshot matrix has not been reviewed. Only Pathfinder received a mobile viewport check in this pass.
- The Three.js chunk is 552 KB minified (137 KB gzip), so Vite reports a chunk-size warning. The WebGL scene is lazy-loaded and has a CSS fallback.

## Database and migration status

The database was not reset. Migrations `0014_catalogue_imports.sql` and `0015_source_review_schedule.sql` add staged imports and manual review dates. `0016_catalogue_record_revisions.sql`, `0017_catalogue_revision_archive.sql` and `0018_scholarship_archive_status.sql` add prior-state snapshots, field history and safe scholarship archiving. `0019_cv_studio.sql` adds owner-scoped student CV and version tables, cascade deletion, template constraints, deduplication and indexes. Earlier migrations through `0013_requirement_not_applicable.sql` remain applied as described above. These migrations are additive and use foreign keys, constraints and indexes.

The integration suite uses named temporary fixtures and removes them at teardown. No production deployment, real public data import or external email transmission was performed. Published counts after the suite were 0 universities, 0 programs and 0 scholarships.

The requested admin browser check was attempted at `/app/admin/catalogue-ops`. The connected browser had a student session and correctly displayed the administrator access gate. Automatic approval review rejected creating a temporary administrator account with a known password, so the signed-in admin dashboard and import wizard could not be visually inspected in this run. Integration coverage verified their server workflows. A browser session already signed in to a local administrator account is needed to complete that visual check.

## Runtime and local startup

The usual ports were already occupied by previews from another checkout. During this verification, this checkout used API port 3003 and frontend port 4177. The browser confirmed the CV Studio empty state and responsive page width; no real CV was created in the signed-in student account. Existing catalogue empty states still contain no fabricated records. `GET /api/health` returned `{"status":"ok","database":"connected"}` during the preceding local verification.

For a normal local run, start PostgreSQL, apply the additive migrations with `npm run db:migrate`, then run `npm run start:server` and `npm run dev`. If ports 3001/4174 are occupied, select free ports and set `PORT`, `PROOFPATH_API_PROXY`, and Vite's `--port` accordingly. Example for the CV Studio review session:

```sh
PORT=3003 npm run start:server
PROOFPATH_API_PROXY=http://127.0.0.1:3003 npm run dev -- --port 4177 --bypass-lock
```

The PDF service uses the `playwright` runtime dependency and needs its matching Chromium browser installed. In this local environment the Playwright browser cache already contains the compatible Chromium build; a fresh server environment should install it with `npx playwright install chromium`.

Set `VITE_PUBLIC_CONTACT_EMAIL` in the local `.env` only to an address intended to appear publicly. `.env` is gitignored; do not include it in an archive or commit.
