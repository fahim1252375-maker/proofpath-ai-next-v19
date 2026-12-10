# ProofPath AI V19 — Owner Authentication Recovery

Audit date: 2026-12-10 (Asia/Dhaka)

## Verdict

**BLOCKED — owner action is required for the authenticated verification step.**

The application already has a guarded, CSRF-protected resend endpoint; the working tree also includes a persistent workspace banner (it is not on Render until the local changes are deployed). A read-only Neon check confirms exactly one owner account at `fahim1252375@icloud.com`, role `student`, `email_verified_at` still `NULL`, zero administrators, and no active verification token. No database write or direct verification bypass was performed.

## PASS

- Verification tokens are generated with the existing cryptographically secure helper, stored only as SHA-256 hashes, expire, and are single-use.
- `POST /api/auth/verify/request` requires the authenticated session, CSRF validation and the existing authentication rate limit; it sends only to the authenticated user's stored email.
- Verification URLs use `PUBLIC_APP_URL` and never log or return the raw token.
- The workspace displays a resend/status-check banner without exposing secrets.
- Resend provider configuration is detected server-side without exposing the API key; the live Render readiness endpoint reports the provider as configured.
- The guarded `admin:bootstrap:owner` command has not been run because the owner remains unverified.

## BLOCKED

- A real verification email was not requested in this execution: no authenticated owner browser session was available, and no local Resend CLI/API credential is present. The staging service's server-side key was not retrieved or exposed.
- Delivery cannot be confirmed through Resend until the authenticated owner uses the staging workspace to request the message.

## NOT RUN

- Owner click-through of the verification link.
- Read-only confirmation that `email_verified_at` became non-null after click-through.
- One-time admin bootstrap, admin API authorization, and admin dashboard access.

## Exact owner action

1. Ensure the reviewed local changes are deployed to the staging service (Render auto-deploy is off), or use an already deployed equivalent that includes the verification banner.
2. Open <https://proofpath-atlas-staging-onma.onrender.com/login> and sign in as the owner.
3. In the workspace, use **Resend verification email** in the verification banner. This calls the guarded endpoint and sends to the stored owner email; do not paste an email address or token into chat.
4. Open the received message from the configured Resend testing sender and click its link.
5. Return to the workspace and use **I verified — check again**.
6. Report that the link was clicked. A follow-up read-only database check must confirm `email_verified_at` before any bootstrap is attempted.

Only after that check passes may the owner-controlled command be considered:

```sh
npm run admin:bootstrap:owner
```

It still requires the owner email and one-time confirmation phrase to be supplied through a protected execution environment; those values must never be pasted into chat. The command aborts unless the database identity is `proofpath_ai_v19`, exactly one target account is locked, it is verified and currently a student, and the pre-existing administrator count is zero.
