# Sector 1 V38 Completion Matrix

Snapshot: 2026-12-13. This report extends V37 in the existing checkout. “Verified” means a local automated test ran; it does not mean an external provider was activated.

| Workstream | V38 state | Evidence / remaining boundary |
|---|---|---|
| V37 preservation | Preserved | V37 migrations 0057 and existing student, agency, institution, catalogue, AI, MCP, visa and email work remain in place. No frontend paths were edited. |
| Payment lifecycle | Implemented locally; provider blocked | Persistent checkout sessions, pending/processing/validated/failure states, IPN server validation, amount/currency/reference checks, duplicate handling, subscription transition only after validation, invoice ledger, expiry sweep, student history and admin ledger. No prices are approved, sandbox credentials are absent/unverified, and no transaction was run. Checkout remains unavailable in current configuration. Refund execution and reconciliation against a real merchant statement remain unavailable. |
| Private object storage | Implemented locally; provider blocked | S3-compatible SigV4 signed PUT/GET/DELETE, short expiries, random keys, per-user ownership, checksum/size/signature validation on completion, PostgreSQL storage preserved, account-cascade deletion queue. No S3/R2 endpoint or bucket was contacted. Size is checked at completion; use a private bucket lifecycle rule to remove abandoned staged uploads. |
| Malware queue | Implemented locally; tested with fake scanner | Database jobs, version-bound SHA-256, skip-locked leases, bounded attempts/backoff, retry endpoint, admin visibility, quarantine on true infected result. Worker reports `not_configured` when scanner is absent and never marks a file clean in that state. No live ClamAV service or EICAR signature test ran. |
| OCR/document review | Improved locally | Existing Tesseract/PDF extraction retained; bounded keyword type hints are explicitly unverified; student corrections are versioned and audited; revocation erases current extracted text and stored revision content. No authenticity decision or structured identity extraction is claimed. |
| Email readiness | Improved locally; provider blocked | Admin configuration preflight validates shape without sending. Existing outbox/retry/provider adapters remain. No test email or mailbox delivery was attempted; provider acceptance would not prove inbox delivery. |
| Calendar | Provider-neutral primitives implemented; providers blocked | Adapter contract, privacy-minimal deterministic task mapping, and AES-256-GCM token encryption helper. There is no Google/Microsoft OAuth callback, connection store, live sync worker, or provider test. No sync is claimed. |
| AI/RAG | Existing architecture preserved; live/evaluation blocked | Published-only retrieval, source citations and offline evaluators remain. V38 did not invoke an external model. No human-labelled evaluation dataset exists; human score is pending. |
| Catalogue and visa governance | Preserved | Review-first ingestion and visa source publication remain; no research/visa facts were added or published. Human official-source review and freshness operations remain owner work. |
| Retention | Framework implemented; legal policy blocked | Classification, disabled-by-default policy drafts, legal holds, audit and a no-delete dry-run endpoint. No retention period is active and no automated deletion was implemented. Document expiry dates are user-entered and are reported separately from legal policy. |
| Security | Local controls and regression coverage added | Ownership checks on storage signing, admin-only queue/retention/billing views, CSRF on mutations, callback validation and no-store on private responses. No independent penetration test was performed. |
| Operations | Prepared locally | Worker/expiry scripts and runbook added. No production scheduler, backup job, monitoring service, or alert routing was configured or verified. |

## Verification evidence

- V38 starting baseline: 67 server test files, 258 tests passed on the disposable local PostgreSQL database.
- V38 focused suite: 9 files, 20 tests passed, including mocked payment settlement and duplicate callback.
- Full post-V38 server suite: 76 files, 278 tests passed on disposable local PostgreSQL.
- Server TypeScript passed; `npm audit --audit-level=moderate` found 0 vulnerabilities; backend `git diff --check` passed.
- A newly created disposable database replayed migrations 0001–0066; a second migration invocation applied no changes.
- Live payment, email, storage, calendar, AI and ClamAV calls: none.

## Migration inventory

- `0058_payment_checkout_lifecycle.sql`
- `0059_document_scan_queue.sql`
- `0060_private_document_object_storage.sql`
- `0061_private_document_versions_storage.sql`
- `0062_document_object_deletion_queue.sql`
- `0063_document_extraction_review_history.sql`
- `0064_data_retention_policy_framework.sql`
- `0065_document_object_delete_cascade.sql`
- `0066_fix_document_object_delete_cascade.sql`

Migration 0066 corrects an account-cascade foreign-key race found by the local storage integration test. No earlier migration was rewritten.

## Completion decision

V38 advances implementation but is **not production-ready**. The payment checkout route cannot be activated with current unpriced plans and absent merchant verification. S3/R2, scanner, email, calendar and AI services are not live. Legal retention approval, human evaluation labels, official research reviews, independent penetration testing, production operations configuration, and Sector 2 contract verification remain required.
