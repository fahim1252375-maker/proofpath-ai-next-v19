# Independent Penetration Test Scope and Report Template

## Authorization and boundaries

- Written owner authorization and exact staging URL/commit: **[owner to complete]**.
- Confirm database isolation, disposable/synthetic data, backups and rollback before testing: **[owner to complete]**.
- In scope: public site, authenticated Student, Agency Owner/Counsellor, Institution Owner/Staff and Administrator flows; documented API routes; session/CSRF, object ownership, tenant isolation, uploads, signed URLs, webhook signature checks, rate limits, security headers and audit trails.
- Out of scope unless separately authorized: production, shared Neon, real customer accounts/data, destructive load tests, denial-of-service, social engineering, third-party provider infrastructure and live payment/email transactions.
- Tester/method/version, dates, source commit, environment, approved test accounts and contact: **[complete]**.

## Test record

For each finding record: unique ID; title; severity and rationale; affected route/API; preconditions; sanitized reproduction steps; expected/observed behavior; impact; evidence with secrets/PII redacted; data accessed/changed; remediation; retest result; owner and date. Do not include tokens, passwords, raw student documents or unredacted session material.

## Required scenarios

1. Authentication/session fixation, logout, recovery and role escalation.
2. CSRF and unsafe cross-origin mutations; reflected/stored/DOM XSS; injection and output encoding.
3. Cross-tenant IDOR across students, agency workspaces, institutions, reviewers and private files.
4. Upload MIME/size/path handling, malware-scan fail-closed behavior, signed URL expiry, consent revocation and deletion queues.
5. Rate limiting, password/account enumeration, API abuse and safe error messages.
6. Webhook signature, replay/idempotency and sandbox billing lifecycle; do not call live payment endpoints.
7. Catalogue publication permissions, source/evidence integrity, immutable reviewer decisions and audit events.
8. Security headers, cookie flags, logs, secret leakage, dependency/configuration review.

## Summary and sign-off

- Scope completion and exclusions: **[complete]**
- Findings by severity / unresolved risk: **[complete]**
- Retest and evidence references: **[complete]**
- Tester independence and conflicts: **[complete]**
- Owner risk acceptance and release decision: **[owner to complete]**

This template is not a penetration test and no independent security assurance is claimed.
