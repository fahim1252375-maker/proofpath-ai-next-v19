# Sector 1 V37 Completion Matrix

Snapshot: 2026-12-13. Scope is the current local backend worktree at `3ae99353` plus its preserved uncommitted implementation. “Tested” means local automated test evidence only.

| Area | State | Evidence in this worktree | Remaining boundary |
| --- | --- | --- | --- |
| Student profiles, privacy, export, deletion | Implemented locally; tested | Existing profile/account routes, account export/deletion, existing integration coverage | Retention period and legal policy require owner/legal approval; no production validation |
| Applications, offers, deposits, documents, history | Partially implemented; tested | `/api/applications` lifecycle, events, student-supplied offer/deposit data, private document links and export | No official university submission integration; student-entered status is not external confirmation |
| Pathfinder stages, tasks, dependencies and history | Implemented locally; tested | Existing fixed 16-stage source, task routes, dependency and event tables, same-owner document links | No scheduled calendar sync; iCalendar compatibility is frontend-generated, not a verified calendar provider integration |
| Visa planning | Partially implemented; tested | Student-owned cases, checklist, appointments, dates, document links, history and reminders; V37 source registry | No country source records are preloaded. Reviewed summaries require owner-supplied sources and independent review. No legal advice or approval decision |
| Pre-departure | Implemented locally; tested | Private plan, tasks/history, emergency contacts, deadlines and reminders | No travel, insurance, accommodation, university registration or external calendar provider integration |
| Agency CRM | Partially implemented; locally tested | Tenant-scoped workspace leads, pipeline stages, counsellor assignment, activities, follow-up tasks, scoped reports, CSV, consent ledger, membership/invitation routes | V34 matrix flags retention/deletion and lawful-contact review; some legacy roles differ from expanded role request; external messaging is inactive |
| Institution OS | Partially implemented; locally tested | Private programmes, enquiries, internal application statuses/notes, student enquiry portal, cohort counts, staff roles, owner verification submission, admin review | No official catalogue onboarding or external application submission. Programme facts remain institution-entered/unverified unless separately reviewed |
| Document Vault | Partially implemented; locally tested | Authenticated DB-backed file bytes, MIME/signature checks, size limit, versioning, owner checks, audit, download, OCR consent/review/revocation, optional ClamAV scan | No S3/R2 adapter or signed object URLs; scanner is synchronous and optional, no durable scan queue/quarantine worker; OCR is local Tesseract text extraction, not verified field classification |
| Notifications | Implemented locally; tested | Transactional in-app generators with idempotency; email outbox, retries, preference suppression and CLI worker | No scheduled production job or real provider delivery test. Resend supports request idempotency; Brevo/Mailpit do not receive an equivalent idempotency header |
| Catalogue governance | Partially implemented; locally tested | Separate research/review/published records, source provenance, review gates, imports/dry-run, corrections, duplicate checks, history and rollback/archive paths | No verified catalogue counts asserted here; human review and permitted official source evidence are required before publish |
| Search and matching | Implemented locally; tested | Published-only university/programme/scholarship retrieval, requirement-aware explainable results, saved lists/comparison | Eligibility is bounded by source evidence; missing or stale evidence must remain insufficient/conditional, not a definitive claim |
| AI/RAG | Partially implemented; mock/local tested | Provider adapters/routing, published-record retrieval, citation metadata, logging/quotas and fallback behavior | No live provider invocation verified. Human-labelled RAG dataset is absent; scores remain pending |
| MCP | Partially implemented; locally tested | Authenticated read-only JSON-RPC catalogue tools: university search/details, programme search/compare, scholarship search | Dedicated evidence and freshness tools are not present as separate tools; no private student MCP access is exposed |
| Billing | Architecture only; no checkout | Existing free-plan ledger and disabled-checkout behavior; V37 sandbox-only SSLCOMMERZ adapter primitives and mocked unit tests | No checkout route/session ledger, IPN endpoint, full idempotent payment lifecycle, pricing approval, sandbox credentials or provider verification. Checkout remains disabled |
| Security | Partially audited; regression-tested | Auth/session/CSRF/CORS controls in existing app, per-route authorization, tenant/ownership tests, private cache headers on sensitive families, `npm audit` result below | Not a penetration test, formal threat model, legal review, production configuration audit or external security assessment |

## V37 additions

- `0057_country_visa_guidance_registry.sql`: country/source registry with freshness, reviewer metadata, two-administrator publication, append-only review history, and no seeded facts.
- Student endpoint: `GET /api/student-journey/visa-guidance/:countryCode` returns only fresh published entries and an explicit empty state.
- Admin endpoints: `GET/POST /api/admin/visa-guidance`, `POST /api/admin/visa-guidance/:id/publish`, and `POST /api/admin/visa-guidance/:id/archive`.
- SSLCOMMERZ sandbox adapter functions pin requests to sandbox endpoints and require explicit sandbox enablement, credentials, and HTTPS callback configuration. This is not a checkout flow and does not claim provider verification.

## Verification snapshot

- Pre-V37 baseline rerun: 65 files, 253 tests passed on disposable PostgreSQL.
- V37 focused Visa registry integration: 1 file, 1 test passed.
- V37 SSLCOMMERZ adapter unit tests: 1 file, 4 tests passed.
- Final full server suite: 67 files, 258 tests passed.
- `npm run typecheck:server` passed; `npm audit --audit-level=moderate` found 0 vulnerabilities; backend diff check passed.
- Fresh disposable database replayed migrations 0001–0057; the second run was a no-op.

No percentage is assigned. Features with provider or policy blockers are not counted as production complete.
