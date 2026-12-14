# V38 Document Intelligence and Private Storage

## Storage architecture

PostgreSQL `bytea` remains supported and existing document bytes are not migrated or deleted. Migrations 0060–0062 add a `postgres|s3` storage discriminator, opaque object key, version-object metadata, and a durable deletion queue. S3-compatible and Cloudflare R2 endpoints use a SigV4 adapter in `server/src/modules/documents/private-object-storage.ts`.

The adapter requires `DOCUMENT_OBJECT_STORAGE_ENABLED=true`, HTTPS `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_REGION` (`auto` is suitable for R2). A randomly generated `private/<uuid>` object key is created server-side. PUT URLs expire in at most five minutes; GET URLs expire in at most three minutes. PUT signs the MIME header. The owner-only upload completion route retrieves the private object and verifies actual byte count, SHA-256, and file signature before marking upload complete and queuing malware scanning. No bucket was contacted, and configuration is disabled by default.

Signed URLs are bearer capabilities: the client must not log or persist them. Private buckets and a bucket lifecycle rule for abandoned staged uploads are deployment requirements. Size is checked at completion; direct PUT can temporarily store oversized content before completion rejects it. Use storage-side limits/short-lived upload policies in the chosen provider before enabling this route for public traffic.

## Routes

| Route | Auth / CSRF | Request / response |
|---|---|---|
| `POST /api/documents/storage-upload-intents` | Student session + CSRF | Request `{fileName,category,mimeType,sizeBytes,sha256,expiresAt?}`. Returns `201` with a private signed PUT URL, required `Content-Type`, expiry and `completionRequired:true`; `503 OBJECT_STORAGE_UNAVAILABLE` when disabled. It does not claim the upload or scan has completed. |
| `POST /api/documents/:id/storage-complete` | Student session + CSRF; document owner | Fetches the uploaded private object and verifies size, MIME signature and hash. Returns `200 {uploadVerified:true,malwareScan:{status:'queued',verified:false}}`; `422` on integrity mismatch. |
| `GET /api/documents/:id/download` | Student session; document owner | PostgreSQL-backed files stream as before. S3-backed files return `{downloadUrl,expiresAt,expiresInSeconds,verified:false}`; URL is private, signed, short-lived and only issued after ownership and quarantine checks. |
| `GET /api/admin/document-scans` | Administrator | Queue counts and bounded job metadata; does not return bytes or OCR text. Scanner state is configuration-only. |
| `POST /api/admin/document-scans/:id/retry` | Administrator + CSRF | Resets a retryable job only when the same live document version still exists; returns `202`. |

## Durable malware queue

Every PostgreSQL upload and successfully completed S3 upload enqueues a scan job keyed by document ID and SHA-256. Workers claim jobs with PostgreSQL `FOR UPDATE SKIP LOCKED`, use short leases, and retry scanner failures with bounded exponential delays (maximum eight attempts). Results distinguish `pending`, `running`, `clean`, `infected`, `error`, and `not_configured`. A file is marked clean only after ClamAV returns its documented clean response for the exact current hash. A missing scanner never becomes clean. Infected files are quarantined by existing download and OCR guards.

Run locally with `npx tsx server/scripts/process-document-scans.ts`. The queue is not scheduled in production. No live ClamAV endpoint or EICAR test was used; existing adapter tests use a synthetic fake scanner.

Deleting an S3-backed document or account enqueues its opaque object key for cleanup; `npx tsx server/scripts/process-document-object-deletions.ts` retries deletion and does not log keys. PostgreSQL-backed document behavior is unchanged.

## OCR and review

Existing local Tesseract and PDF extraction remain bounded to 10 MB, with PDF OCR limited to five pages and extracted text limited by the existing route. Explicit per-request consent is required. The added keyword classifier stores a candidate type and matched signals in provenance; it returns `unknown` when unsupported, with `verified:false`. No authenticity verdict or authoritative field extraction is made.

Student edits remain review-only. Corrections increment `extraction_version` and record prior field values and hashes. Consent revocation erases current extracted fields, confidence, and correction history. Original documents remain student data until their own deletion/retention workflow; revoking OCR consent is not document deletion.

Migration `0063_document_extraction_review_history.sql` adds revision records. No paid OCR or external AI provider is activated.
