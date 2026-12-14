# External Provider Report

> Historical V41–V45 provider snapshot. Since then, ClamAV was exercised against an isolated local Docker service and local Ollama against an already-installed model. Current levels and external blockers are in [provider integration](PROOFPATH_PROVIDER_INTEGRATION_REPORT.md). No hosted provider is claimed live.

Date: 2026-12-14 (Asia/Dhaka)

## Implemented or already present

- Google Calendar and Microsoft Graph Calendar OAuth/event adapters are implemented locally and mocked lifecycle tests pass.
- The container image now includes Tesseract English and Poppler. A real local OCR engine invocation succeeded in the image as the non-root application user.
- Existing adapters for SSLCOMMERZ, S3-compatible storage/signing, transactional email, and ClamAV were inspected. ClamAV is fail-closed when unavailable.

## Not live-verified

No Google/Microsoft OAuth client, payment sandbox, object-storage credentials, email-provider credentials, AI credentials, or ClamAV service is configured in this local environment. No external provider request, payment, email delivery, file upload, or malware scan was performed. Calendar tests mock provider responses; OCR test is local-container evidence only.

Owner must configure each provider in the correct staging environment and run its sandbox check before claiming live readiness. Keep API secrets in Render’s secret manager, never in source or chat.


## Verification status

- **Implemented:** Calendar provider adapters implemented; other existing adapters inspected.
- **Locally tested:** Calendar integration tests use mocked endpoints; local Tesseract OCR PASS.
- **Authenticated browser tested:** Calendar role/settings UI tested, but no provider connection was made.
- **Provider sandbox tested:** Not tested for any provider.
- **Staging verified:** Not verified.
- **Production verified:** Not performed.
- **Blocked:** Owner must create sandbox clients/services and authorize external checks.
