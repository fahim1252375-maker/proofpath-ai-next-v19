# Backend Integration Report

> Historical V41–V45 snapshot. For the current follow-up branch, local Ollama, migration-runner, backup/restore and ClamAV results, see [backend completion](PROOFPATH_BACKEND_COMPLETION_REPORT.md) and [end-to-end tests](PROOFPATH_END_TO_END_TEST_REPORT.md). Current implementation commit: `7e92f2ad3aae084a276f482ad50719ff81b67070`.

Date: 2026-12-14 (Asia/Dhaka)

## Calendar integration

- Added `/api/integrations/calendar` routes for status, provider connect, OAuth callback, sync and local disconnect.
- Providers: Google Calendar and Microsoft Graph Calendar.
- OAuth: maintained `openid-client` 6.9.1, fixed provider issuer discovery, authorization-code flow, S256 PKCE, random state hashed at rest and bound to the signed-in user/session, one-use expiry, scope checks, and refresh-token support.
- Credentials: access/refresh tokens and PKCE verifier are AES-256-GCM encrypted using `CALENDAR_TOKEN_ENCRYPTION_KEY`. Responses do not return tokens.
- Privacy: sync sends a generic “ProofPath task deadline” all-day event and a generic description; it omits task names, notes, and student identity.
- Idempotency: stable event identifiers/transaction IDs and per-user task mapping; completed/cancelled task events are removed during sync.
- Authorization: connect and sync require CSRF, authenticated adult Student account, and provider configuration. Admin and ineligible accounts cannot connect.

## Verification

- Focused provider/OAuth tests: 5/5 PASS (mocked provider endpoints; no external OAuth call).
- Full server suite: 80 files, 291 tests PASS against a disposable local PostgreSQL database.
- Production build, frontend and server typechecks: PASS.
- Migration 0067 applied only to disposable local databases. No shared or hosted DB was modified.

## Remaining work

Owner must register provider OAuth clients, set exact callback URLs, provide the encryption key through the approved secret manager, and test consent/token refresh in provider sandboxes. No live provider connection is claimed.


## Verification status

- **Implemented:** Calendar OAuth, token protection, task sync and migration implemented locally.
- **Locally tested:** Mocked OAuth/provider tests and 291-test server suite PASS.
- **Authenticated browser tested:** Calendar Settings eligibility and admin isolation PASS; no live calendar link tested.
- **Provider sandbox tested:** Not tested; no owner OAuth clients/secrets.
- **Staging verified:** Not verified.
- **Production verified:** Not performed.
- **Blocked:** OAuth client setup and sandbox authorization/refresh remain owner actions.
