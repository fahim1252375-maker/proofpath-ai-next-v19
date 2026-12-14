# V34 Document Intelligence Checkpoint — 13 December 2026

## Implemented locally

- Existing private document ownership, versioning, and audit behavior is preserved.
- Per-document OCR requires a visible consent checkbox before the request is sent.
- OCR is local Tesseract only. PDF conversion is limited to the first five pages; temporary input and converted pages are removed after processing.
- The application verifies the stored source SHA-256 before analysis and records the source hash, OCR method, language, page count, and cleanup status with the extraction.
- OCR text is saved as `needs_confirmation`; it does not update a profile or assert that the original document is authentic.
- Students can correct text, explicitly mark it reviewed, or revoke analysis consent. Revocation erases derived text and confidence, adds revocation provenance, writes an audit event, and prevents later edits to that extraction.
- Upload and version endpoints check file signatures against the selected MIME type. The document route has a scoped 7 MB JSON envelope for base64 overhead while other API JSON bodies remain limited to 2 MB; the stored binary limit remains 5 MB.
- Private document API responses are marked `private, no-store`. Analysis and uploads are rate-limited and local OCR concurrency is bounded in-process.

## Verification

- Client and server TypeScript checks passed.
- `server/test/application-os.integration.test.ts`: 4 tests passed, including a payload above the general 2 MB JSON limit, MIME mismatch rejection, ownership denial, consent, review, revocation, and document cleanup.
- Authenticated Student browser workflow passed against disposable PostgreSQL: local OCR returned Tesseract text with matching source hash and provenance; the owner could review and revoke; unauthenticated and second-Student reads were denied; derived text was erased; synthetic accounts and records were removed.
- Responsive layout passed at 360, 390, 768, 1024, 1280, and 1440 px. Tagged Axe scan reported 0 violations and the browser reported no runtime errors.
- Browser evidence: `artifacts/v34/browser-document-intelligence-20261213-b/`.
- The first browser pass found five contrast violations; colors were adjusted and the complete browser pass was rerun successfully. Its evidence remains preserved at `artifacts/v34/browser-document-intelligence-20261213-a/` and `...-b/` respectively.
- No migration was added or run for this feature. Tests used the existing disposable local database only.

## Remaining scope and limits

OCR currently returns reviewable text rather than claims about structured names, grades, identity, or authenticity. Malware scanning, external storage, provider-backed OCR, retention automation, and staging validation are not implemented or claimed. Existing email settings do not cause document processing or outbound delivery.

The broader V34 workspace remains uncommitted and unpublished. No shared Neon, Render, production, catalogue records, or research evidence were changed.
