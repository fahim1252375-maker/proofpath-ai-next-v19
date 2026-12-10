# ProofPath AI V19 — Free Email Setup

## Implementation status

Brevo is now a first-class server-side provider in `server/src/modules/auth/email.ts`. The existing Resend adapter path remains available for compatibility with the current Render configuration, but new free-tier setup should use Brevo.

Resend configuration now also handles a blank `EMAIL_API_KEY` safely: a whitespace-only generic value no longer masks `RESEND_API_KEY`. The authenticated workspace shows a persistent verification banner with CSRF-protected resend and status-check actions; verification tokens remain server-side only.

Required server variables:

```text
EMAIL_PROVIDER=brevo
BREVO_API_KEY=<server-side secret>
EMAIL_FROM=ProofPath <verified-sender@example.com>
PUBLIC_APP_URL=https://proofpath-atlas-staging-onma.onrender.com
EMAIL_BASE_URL=https://api.brevo.com/v3
EMAIL_TIMEOUT_MS=8000
```

Optional:

```text
EMAIL_REPLY_TO=<monitored inbox>
```

Never put `BREVO_API_KEY` in Vite variables, source files, reports, browser storage or chat.

## Free-tier limitation

Brevo’s Free plan currently includes transactional email and 300 sends per day, but adds Brevo branding. It is suitable for controlled owner/testing traffic, not a guarantee of production deliverability.

Brevo permits adding a sender and verifying it with a six-digit code sent to that address. A free-mail sender can be individually verified, but its domain cannot be authenticated with SPF/DKIM/DMARC. Brevo may rewrite the visible sender to a Brevo-managed address, and Gmail/Yahoo/Microsoft delivery can be filtered or rejected. A custom domain is therefore still recommended for production, but purchasing one is not required for this owner-controlled test path.

## Owner dashboard steps

1. In Brevo, activate the Transactional platform.
2. Open **Settings → Senders, Domains, IPs → Senders**.
3. Choose **Add a sender** and enter an address the owner can access.
4. Enter the six-digit verification code received at that address.
5. Create a transactional API key and keep it in the owner’s password manager.
6. Add the variables above to Render’s secure Environment page. Do not replace unrelated variables.
7. Keep `RESEND_API_KEY` unchanged until Brevo delivery is verified; it is only a compatibility fallback.
8. Run one synthetic registration or password-recovery test and confirm delivery in Brevo logs and the recipient mailbox.

No Render environment variable was changed by this execution.

## Authentication behavior

Registration, verification resend, password recovery, password reset and password-change notifications all use the same provider boundary. Tokens remain random, hashed in `auth_tokens`, expiring and single-use. Provider failures return a bounded status and never return or log the token.

## Evidence

- Synthetic Brevo request test: PASS.
- Synthetic Resend alias and blank-key fallback tests: PASS.
- Plain-text and HTML payload: PASS.
- Timeout and transient retry behavior: PASS.
- Live Brevo delivery: NOT RUN — no Brevo key was supplied and no external send was made.
