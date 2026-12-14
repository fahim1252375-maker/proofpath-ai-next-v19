# Sector 1 V37 API Integration Contract

Local backend contract snapshot: 2026-12-13. Routes listed here are mounted in `server/src/app.ts`. If an endpoint is absent below, do not invent it in the client; use the implementation status and blocker table.

## Shared contract

- Base path: `/api`. JSON API. Session-cookie authentication is used by the existing auth module.
- Obtain CSRF token with `GET /api/auth/csrf`; send the returned `csrfToken` in `X-CSRF-Token` on unsafe methods. Mutations remain subject to route rate limits.
- Protected routes require a session; workspace routes also require an active membership and role check; admin routes require platform admin authorization.
- Standard error shape: `{ "error": { "code": "REQUEST_ERROR|NOT_FOUND|INTERNAL_ERROR|...", "message": "..." } }`. Common statuses: `400` invalid schema, `401` unauthenticated, `403` role/CSRF denied, `404` resource outside caller visibility, `409` lifecycle conflict, `429` throttled, `503` provider unavailable.
- Authenticated profile, document, student journey, and workspace routes use private caching; sensitive route modules explicitly set `Cache-Control: private, no-store`. Frontend must not place these responses in shared caches.
- Pagination is route-specific. Prefer explicit returned `limit`, `offset`, `total` where present. Search routes use their own query names and limits.
- `204` means the row was deleted. `not_configured`, `unverified`, `needs_confirmation`, `student_reported_*`, and empty arrays are meaningful states.

## Student OS

### Accounts and applications

| Method and path | Auth/role | Request | Response / ownership |
| --- | --- | --- | --- |
| `GET/PUT /api/profiles/me` | Student session; PUT + CSRF | Profile fields validated by profile schema | Current account profile only |
| `GET/POST /api/profiles/goals`, `DELETE /api/profiles/goals/:id` | Student session; writes + CSRF | Goal payload per route schema | Caller-owned academic goals |
| `GET/POST /api/profiles/subjects`, `DELETE /api/profiles/subjects/:id` | Student session; writes + CSRF | Subject payload per route schema | Caller-owned subjects |
| `GET/POST /api/profiles/skills`, `DELETE /api/profiles/skills/:id` | Student session; writes + CSRF | Skill payload per route schema | Caller-owned skills |
| `GET/POST /api/profiles/achievements`, `DELETE /api/profiles/achievements/:id` | Student session; writes + CSRF | Achievement payload per route schema | Caller-owned achievements |
| `GET/PUT /api/profiles/onboarding`, `GET/PUT /api/profiles/preferences`, `GET/PUT /api/profiles/preferences/alerts` | Student session; writes + CSRF | Validated onboarding/preferences/alert preference fields | Caller-owned preferences |
| `GET /api/account/export` | Student session | None | JSON export includes the caller’s profile, applications, tasks, notifications, documents/metadata, Pathfinder, workspace consents, institution enquiries and student journey data |
| `DELETE /api/account` | Student session + CSRF | `{ confirmEmail: string }` | `204` after existing deletion/redaction workflow |
| `GET /api/applications` | Student session | None | `{ applications: [...] }`, account-owned rows |
| `POST /api/applications` | Student session + CSRF | `{ opportunityId: UUID, notes?: string }` | `201` application owned by caller |
| `GET /api/applications/:id` | Student session | None | Application detail only if caller owns it; otherwise `404` |
| `PATCH /api/applications/:id` | Student session + CSRF | Validated status/notes/deadline/offer/deposit fields supported by route | Updated student-owned application and event history; no external submission claim |
| `POST /api/applications/:id/submission-evidence` | Student session + CSRF | Student-supplied submission assertion/evidence fields | Stores student evidence only; not an integration confirmation |
| `POST /api/applications/:id/tasks` | Student session + CSRF | Task fields supported by route schema | Application-linked task if the application is caller-owned |
| `POST /api/applications/:id/documents` | Student session + CSRF | `{ documentId: UUID, ... }` | Link only to caller-owned document |
| `DELETE /api/applications/:id/documents/:documentId` | Student session + CSRF | None | Removes caller-owned association; `204` |
| `GET /api/applications/offers/compare` | Student session | None | Caller-owned offer comparison data |

Application status, offers, rejection and deposit information are student-entered unless a future authorized provider integration confirms them. Never display “submitted” as an external fact solely from `submission-evidence`.

### Pathfinder

Mounted at `/api/pathfinder`; fixed stage identifiers are defined by the existing server source of truth and must not be renamed by the frontend.

- Preferences/profile: `GET /profile`, `PUT /profile`; `PUT` validates countries, entry year, budget/currency pair, tests and study mode.
- Search/matches: `GET /matches`, `GET /recommendations`.
- Milestones: `GET/POST /milestones`, `PATCH/DELETE /milestones/:id`; mutations are account-scoped.
- Saved recommendations: `PUT/DELETE /recommendations/:programId`; record must be published.
- Tasks: `GET/POST /tasks`, `GET /tasks/documents`, `GET /tasks/:id/events`, `PATCH /tasks/:id`. Task creates/updates preserve stage dependency checks, ownership, history and private document-link rules in the current route handler.
- `DELETE /api/student-journey/predeparture/tasks/:id/history` does not exist; history is read at `GET /api/student-journey/predeparture/tasks/:id/history`. There is no server calendar synchronization endpoint. Client-generated calendar files do not mean a calendar provider has synchronized.

### Visa and pre-departure

All routes below require a student session, CSRF for mutations, and operate only on the authenticated account. `GET` responses are `private, no-store`.

| Method and path | Request | Response |
| --- | --- | --- |
| `GET /api/student-journey` | None | `{ predeparture, predepartureTasks, emergencyContacts, visaCases, limits, policy }` |
| `PUT /api/student-journey/predeparture` | Partial object: `destinationCountry`, `departureDate`, `accommodationStatus`, `accommodationName`, `accommodationAddress`, `flightNumber`, `arrivalAirport`, `arrivalAt`, `insuranceStatus`, `registrationStatus` | `{ predeparture }` |
| `POST /api/student-journey/predeparture/tasks` | `{ taskType, title, notes?, dueDate?, sourceTitle?, sourceUrl? }`; source fields must be paired and HTTPS | `201 { task, sourceVerified:false }` |
| `PATCH /api/student-journey/predeparture/tasks/:id` | Non-empty partial task object | `{ task }`; completion timestamp is server-managed |
| `GET /api/student-journey/predeparture/tasks/:id/history` | None | `{ events:[{id,event_type,from_status,to_status,changes,created_at}] }`; owner-only |
| `DELETE /api/student-journey/predeparture/tasks/:id` | None | `204`; owner-only |
| `POST /api/student-journey/predeparture/emergency-contacts` | `{ fullName, relationship, phone, email?, countryCode? }` | `201 { contact }`; max ten contacts/account |
| `PATCH /api/student-journey/predeparture/emergency-contacts/:id` | Non-empty partial contact object | `{ contact }`; owner-only |
| `DELETE /api/student-journey/predeparture/emergency-contacts/:id` | None | `204`; owner-only |
| `POST /api/student-journey/visa-cases` | `{ destinationCountry, institutionName?, programmeName?, deadline?, sourceTitle?, sourceUrl? }` | `201 { visaCase, sourceVerified:false, officialSubmissionConfirmed:false }` |
| `PATCH /api/student-journey/visa-cases/:id` | Supported status, deadline, appointment, source and note updates | `{ visaCase, officialSubmissionConfirmed:false }`; status transitions are validated |
| `GET /api/student-journey/visa-cases/:id/history` | None | `{ events:[...] }`; owner-only |
| `POST /api/student-journey/visa-cases/:id/checklist` | `{ itemType, title, notes?, dueDate?, documentId?, sourceTitle?, sourceUrl? }` | `201 { item, documentLinkPrivate:true }`; optional document must be caller-owned |
| `PATCH /api/student-journey/visa-cases/:caseId/checklist/:itemId` | Non-empty partial checklist object | `{ item }`; owner-only |
| `DELETE /api/student-journey/visa-cases/:caseId/checklist/:itemId` | None | `204`; owner-only |
| `GET /api/student-journey/visa-guidance/:countryCode` | Two-letter country code | `{ countryCode, available, sources, policy, emptyState }`; only fresh, human-reviewed entries are returned |

Visa `sourceUrl` entered in a student case is not independently verified. The guidance endpoint may return an empty state until reviewed source content is entered; it is not legal advice or a visa decision.

### Documents

Mounted at `/api/documents`; all listed operations require the owner’s session. Uploads use a scoped 7 MB JSON envelope for base64 overhead and a 5 MB decoded-file limit.

- `GET /` list/usage; `POST /` upload `{ fileName, category, mimeType, contentBase64, expiresAt? }`.
- `GET /:id` metadata; `GET /:id/download` authorized private bytes with `private, no-store` and audit event.
- `POST /:id/scan` executes the configured ClamAV adapter synchronously; response state is `clean`, `infected`, `error`, or `not_configured`. Only scanner response may yield `clean`.
- `POST /:id/versions` replaces content after saving version history.
- `POST /:id/extractions` requires explicit consent and runs local Tesseract for supported PDFs/images; result begins `needs_confirmation` and `confirmed:false`.
- `PATCH /:id/extractions/:extractionId` accepts user-reviewed fields; `POST /:id/extractions/:extractionId/revoke` erases derived text/confidence; `DELETE /:id` removes owner data.
- File bytes currently live in PostgreSQL `bytea`; no signed object-storage upload/download API exists.

### Notifications

- `GET /api/notifications`; `PATCH /api/notifications/:id/read` is owner-scoped.
- `GET /api/intelligence/alerts`; `POST /api/intelligence/alerts/run` generates idempotent in-app alerts for the current user under existing preference rules.
- Email outbox has no public CRUD endpoint. The maintenance script `server/scripts/generate-user-alerts.ts` runs bounded alert generation and optional outbox delivery. Delivery is off unless `ALERT_EMAIL_DELIVERY_ENABLED=true`; a provider acceptance is not mailbox delivery.

## Agency CRM and workspaces

All workspace paths are under `/api/workspaces`. Membership and role are checked on every request. Workspace identifiers do not authorize access by themselves.

- Lifecycle: `GET /`, `POST /`, `GET /:workspaceId`, `GET /:workspaceId/members`, `GET /:workspaceId/events`, invitation list/create/accept/delete, member delete, student assignment and consent notice/read/grant/withdraw.
- Student sharing: `GET /:workspaceId/counsellor/students`, `GET /:workspaceId/agency/overview`, `GET /:workspaceId/students/:studentId/summary`; personal fields require active explicit consent and appropriate assigned role.
- CRM: `GET/POST /:workspaceId/agency/crm/leads`, `PATCH /:workspaceId/agency/crm/leads/:leadId`, `POST /:workspaceId/agency/crm/leads/:leadId/activities`, `POST /:workspaceId/agency/crm/leads/:leadId/tasks`, `PATCH /:workspaceId/agency/crm/tasks/:taskId`, `GET /:workspaceId/agency/crm/report`, `GET /:workspaceId/agency/crm/report.csv`.
- Lead creation/update body fields are strictly validated in `server/src/modules/workspaces/agency-crm-routes.ts`; use the route’s exact schema. CSV is aggregate/PII-restricted according to role.
- `converted` is an agency pipeline stage, not proof of paid conversion. External email/calendar communication is not live.

## Institution OS

All workspace operations are under `/api/workspaces/:workspaceId/institution`; active institution membership and route role are mandatory.

- Verification: `GET/PUT /:workspaceId/institution/verification`, owner only. `PUT` accepts `{ institutionLegalName, countryCode, officialWebsiteUrl, evidenceSourceUrl, registrationReference? }`, with HTTPS references. It returns `organizationVerified:false` and `status:'pending'` until review.
- Student portal: `GET /:workspaceId/institution/student`, `POST /:workspaceId/institution/student/enquiries`; student identity derives from session and contact permission/age-band restrictions are enforced.
- Operations: `GET /:workspaceId/institution/operations`, `GET /:workspaceId/institution/report`, `POST /:workspaceId/institution/programmes`, `PATCH /:workspaceId/institution/programmes/:programmeId`, `POST /:workspaceId/institution/enquiries`, `PATCH /:workspaceId/institution/enquiries/:enquiryId`, internal conversion `POST /:workspaceId/institution/enquiries/:enquiryId/applications`, and application review `PATCH /:workspaceId/institution/applications/:applicationId`.
- Institution programme facts remain `institution_entered_unverified`. An enquiry is not an admission; internal offer/rejection status is not an external institution system decision.
- Admin identity review: `GET /api/admin/institution-verifications/queue?status=&limit=&offset=`, `POST /api/admin/institution-verifications/:workspaceId/review` with `{ decision, reviewerNote, reviewedSourceUrl? }`. `verified` requires an official HTTPS review source and note.

## Research, catalogue and evidence

- Public/search: `GET /api/education/universities`, `/universities/:id`, `/programs`, `/programs/:id`; scholarship search/details at `GET /api/scholarships` and `/:id`; student shortlist/comparison routes at `/api/education` and `/api/scholarships`.
- Corrections: `GET /api/catalogue/corrections/status?type=&recordId=`, authenticated `GET /mine`, authenticated `POST /`; admin `GET/PATCH /api/admin/catalogue-corrections[/ :id]`.
- Imports/review: admin catalogue dashboard/templates, `POST /api/admin/catalogue/dry-run`, `GET /imports`, `GET /imports/:id`, explicit `POST /imports/:id/confirm`, source freshness `GET/PATCH /verification`, record lifecycle/history routes under `/api/admin/catalogue/records`, decisions under `/api/admin/catalogue-review` and evidence gates under `/api/admin/catalogue-gates`.
- Dry-run is not publication. Import candidates remain unpublished until validated/reviewed under the existing workflow. The worktree does not certify the real-world completeness of catalogue records.

## AI, matching and MCP

- Copilot: `GET /api/copilot/status`, conversation list/create/detail/delete, `POST /api/copilot/conversations/:id/messages`, streaming and structured message routes. Responses depend on configured provider availability. Local provider mocks do not establish a live connection.
- Matching/eligibility: `GET /api/intelligence/matches`, `POST /api/intelligence/eligibility/evaluate`, `POST /api/intelligence/matches/run`; use evidence/citation and uncertainty fields from the response, not a hard-coded eligibility badge.
- MCP: authenticated `POST /api/mcp` JSON-RPC tools: `search_universities`, `get_university_details`, `search_programmes`, `compare_programmes`, `search_scholarships`. Read-only; searches only published records with permitted official references. No public MCP tool exposes student data.
- RAG evaluation is a script, not an API. Existing evaluation blocks without approved human-labelled query sets; no score should be shown.

## Commercial, admin and health

- `GET /api/commercial/plans` returns plan rows plus `checkoutEnabled:false`; `GET /api/commercial/subscription` returns current account plan. No checkout, invoice, payment history, cancellation or refund customer endpoint currently exists.
- `GET /api/admin/commercial/analytics` and admin billing views are read-only/local ledger views; recorded rows are not settlement proof.
- `GET /api/admin/integrations/readiness` is admin-only configuration reporting. `GET /api/health` and `/api/health/readiness` expose service/database/provider readiness without claiming live external validation.
- V37 adds `sslcommerz-sandbox.ts` adapter functions only. No HTTP route calls them, no IPN/webhook route is present, and no provider transaction was performed.

## Other existing student APIs

- Opportunities: `GET /api/opportunities`, `GET /api/opportunities/:id`, authenticated saved list `GET /api/opportunities/saved`, `PUT/DELETE /api/opportunities/:id/save`, authenticated `POST /api/opportunities/:id/eligibility`.
- Global tasks: `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/:id`; task/application ownership is enforced in the route.
- Readiness: `GET /api/readiness`, `POST /api/readiness/assess`, `GET /api/readiness/consistency`.
- Scholarships: `GET /api/scholarships`, `GET /api/scholarships/:id`, `GET /api/scholarships/matches`, `GET /api/scholarships/shortlist`, `PUT/DELETE /api/scholarships/:id/shortlist`.
- Study/test planning: `/api/test-plans` list/create/update/delete plus nested session create/update/delete; `/api/budgets` list/create/delete and nested item/scenario routes.
- Research: `/api/research/items` list/create/update/delete and `/api/research/saved-searches` list/create/update/delete. Private data is session-owned.
- Auth: `GET /api/auth/csrf`, `GET /api/auth/me`, registration/login/logout, verification, password recovery/reset/change endpoints. Do not implement auth flows independently in the frontend.

## V38 API addendum (current)

The V37 statements above describing absent payment lifecycle endpoints are historical and are superseded by these sandbox-only routes. Current plans remain unpriced, so checkout returns unavailable and no payment provider was contacted.

### Payments

- `POST /api/commercial/checkout` — authenticated student + CSRF. Body: `{planCode,idempotencyKey,customer:{name,address,city,postcode,phone}}`. The server supplies account email and reads amount/currency from an available priced BDT plan. `201` returns sandbox `gatewayUrl`, session `id`, status and expiry; repeat key returns `200` with current session but no gateway URL; missing sandbox config returns `503 CHECKOUT_UNAVAILABLE`; unpriced/unavailable plan returns `400`. No client success state grants entitlement.
- `POST /api/commercial/checkout/ipn` — public provider callback, URL-encoded or JSON `{val_id,tran_id}`. Server-side transaction validation is mandatory. Success `200 {accepted:true,validated:true}`; duplicate `200 {accepted:true,duplicate:true}`; mismatch `400`, unknown transaction `404`, provider outage `503`. Rate limited; no raw callback payload is persisted.
- `GET /api/commercial/checkout/return/success|fail|cancel` — public informational browser return, `202`; does not mutate state.
- `GET /api/commercial/checkout/:id` — authenticated, owner-only, private/no-store status.
- `GET /api/commercial/checkout/history?limit=&before=&beforeId=` — authenticated own-user payment/invoice history with cursor pagination.
- `GET /api/admin/billing?limit=` — admin-only ledger/checkout/invoice list and status counts. It does not represent settlement proof. Refund execution is unavailable.

### Document storage and scanning

- `POST /api/documents/storage-upload-intents` — authenticated owner + CSRF. Body `{fileName,category,mimeType,sizeBytes,sha256,expiresAt?}`; returns an expiring signed private S3-compatible PUT URL and required content-type header. `503 OBJECT_STORAGE_UNAVAILABLE` when not configured. Size/hash/signature must be validated at completion; the intent does not assert upload completion.
- `POST /api/documents/:id/storage-complete` — owner + CSRF; server retrieves the object and validates byte count, file signature and SHA-256, then queues a scan. `422` means no verified upload; `503` means storage unavailable.
- `GET /api/documents/:id/download` — owner only. PostgreSQL objects stream as before; S3 objects return a short-lived signed URL. Infected documents return `423 DOCUMENT_QUARANTINED`; private/no-store.
- `GET /api/admin/document-scans?status=&limit=` and `POST /api/admin/document-scans/:id/retry` — administrator; retry mutation requires CSRF. Queue view omits file bytes/OCR text.

### Retention and integrations

- `GET /api/admin/data-retention/policies`, `PUT /api/admin/data-retention/policies/:key`, `GET /api/admin/data-retention/dry-run`, `GET/POST /api/admin/data-retention/holds`, and `DELETE /api/admin/data-retention/holds/:id` — administrator; mutations require CSRF. Policies are saved disabled, dry-run never deletes, and legal approval is pending. Hold request body `{subjectType,subjectId,scope,reasonReference}`; release is append-preserving by setting `released_at`.
- `POST /api/admin/integrations/email/preflight` — administrator + CSRF. Checks configuration/sender syntax only; returns `deliveryAttempted:false`. No email is sent.
- `GET /api/admin/integrations/readiness` remains configuration-only for email, AI, discovery and payment.
- Calendar OAuth/sync APIs are unavailable. The V38 provider-neutral calendar interface has no client endpoint or active provider.

All existing student journey, agency workspace, institution, catalogue, evidence, search, notifications and MCP endpoints in this document remain in effect. The separate V38 frontend matrix identifies availability and provider boundaries.
