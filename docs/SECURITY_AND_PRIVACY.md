# Security and Privacy Review Notes

## Source controls observed

- HTTP-only session cookies, SameSite configuration, CSRF token/origin checks, authenticated route guards, server-side admin checks and Helmet are present in source.
- Sensitive account routes use account-scoped ownership predicates; public enquiry and selected high-risk routes have rate limits.
- AI keys are read by server code. Prompt and retrieval boundaries exclude reviewer queues from student catalogue tools.
- Document operations include consent and deletion logic in source; external processing is not assumed.
- Workspace routes require an authenticated session, CSRF on mutations, role checks, membership checks and rate limits on creation/invites/consent. Invitation tokens are SHA-256 hashed, expire after seven days, are shown once, and are not emailed by this foundation.
- Student data sharing is opt-in by scope and blocked unless the account has the existing `18_plus` age classification. Unknown and under-18 accounts are denied. The product currently has no user-facing age-assurance workflow, so adult consent is unavailable to default new accounts until an owner-approved age-assurance process exists.
- The consent ledger is append-only and monotonically sequenced. Consent belongs to a specific membership instance; membership removal/re-invitation requires fresh consent. Summaries exclude uploaded file contents, private application notes, private Copilot conversations, financial account data and reviewer queues. A shared-data read and consent withdrawal are serialized on the membership row.
- Last-owner account deletion closes the workspace and records an audit event; normal membership removal prevents an owner from removing themselves or the last owner.
- Public Evidence Passport responses include only published record/source fields and selected public lineage metadata. Synthetic integration coverage confirms review notes and reviewer identifiers are not serialized.

## Local verification limits

This review ran only against a newly created disposable local PostgreSQL database and synthetic accounts. It did not scan or write shared Neon, inspect Render secrets, perform a penetration test, validate provider contracts, or verify a live deployment. Workspace consent eligibility uses the existing `18_plus` classification, but no user-facing age-assurance flow exists; the classification is not independently verified by this feature. The workspace foundation still needs independent security/privacy review before real organizations or student records use it.

## Required before commercial or institution use

Obtain professional review of applicable Bangladesh privacy, consumer, payment, minors and cross-border transfer obligations; validate processor terms and retention; perform tenant-isolation and upload-threat testing; verify owner/admin controls; and approve a documented deletion/export policy. This document is not a legal compliance certification.
