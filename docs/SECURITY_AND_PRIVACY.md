# Security and Privacy Review Notes

## Source controls observed

- HTTP-only session cookies, SameSite configuration, CSRF token/origin checks, authenticated route guards, server-side admin checks and Helmet are present in source.
- Sensitive account routes use account-scoped ownership predicates; public enquiry and selected high-risk routes have rate limits.
- AI keys are read by server code. Prompt and retrieval boundaries exclude reviewer queues from student catalogue tools.
- Document operations include consent and deletion logic in source; external processing is not assumed.

## Local verification limits

This review ran only against a disposable local PostgreSQL database and synthetic accounts. It did not scan or write shared Neon, inspect Render secrets, perform a penetration test, validate provider contracts, or verify a live deployment. Workspace/tenant schema is absent from this checkout, so agency/institution isolation is not implemented here.

## Required before commercial or institution use

Obtain professional review of applicable Bangladesh privacy, consumer, payment, minors and cross-border transfer obligations; validate processor terms and retention; perform tenant-isolation and upload-threat testing; verify owner/admin controls; and approve a documented deletion/export policy. This document is not a legal compliance certification.
