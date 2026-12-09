# V19 Security Audit

## PASS / preserved controls

- Password/session, CSRF, Origin/CORS, role checks and ownership checks remain in the existing Express boundary.
- Helmet, rate limits, bounded JSON payloads, upload validation and SSRF-safe acquisition remain enabled.
- Static V19 production changes do not weaken authentication, cookies, database access or authorization.
- Secrets were not printed or copied into reports. `.env`/`.env.local` were not changed.
- Public deployment was not attempted, so no external endpoint or student data was exposed.

## NOT RUN

- OWASP ZAP against a public origin.
- External TLS/header scan and provider log review.
- Physical-device and screen-reader security/accessibility sessions.

## Owner review before deployment

Set exact `PUBLIC_APP_URL`, `CORS_ORIGINS`, `TRUST_PROXY_HOPS`, secure cookie settings and provider secrets in the deployment secret manager. Do not paste credentials into GitHub, Render logs or chat.

## Gitleaks review

- Supplied historical report: 121 `generic-api-key` findings.
- Fresh filesystem scan reproduced the same 121 findings.
- Classification: 1 UUID batch identifier, 82 ingestion/historical identifiers, 35 API decision-mapping strings, and 2 documented synthetic/placeholder references.
- The reviewer draft export contains empty `reviewer_id` and `reviewer_name` fields; no named human identity was found.
- Staged-content scan returned one remaining `generic-api-key` false positive in `scripts/slice69-generate-review-assets.mjs`; it is an API decision mapping string, not a credential.
- Confirmed live credentials, credentialed database URLs, private keys and provider tokens: 0.
