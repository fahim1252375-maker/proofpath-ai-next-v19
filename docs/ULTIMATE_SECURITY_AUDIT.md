# ProofPath AI — Ultimate security audit

**Scope:** source review, local automated regression tests, local role-based browser checks and read-only service inspection. No penetration test or production mutation was performed.

## Controls observed

- HTTP-only session cookies, CSRF protection on authenticated write routes, authentication middleware and server-side administrator guards.
- Student-owned application, document, conversation, comparison and budget queries include user ownership constraints.
- Catalogue publication routes preserve verification/source gates; public education/MCP reads are restricted to published records.
- Research review is separated from student preview; the 71-candidate private batch is not exposed as public catalogue content.
- Integration readiness returns configuration status only. The AI usage API and new UI contain aggregates, not student identifiers. Tests verify unauthenticated and Student access denial for the admin usage route.
- Upload/document parsing code includes validation and scoped document access; provider calls are gated. No real student document was used.

## Findings and residual risk

1. **Tenant isolation is absent.** Organization memberships and tenant-scoped access must be designed and tested before agency/institution launch.
2. **Webhook security is not implemented because payment is disabled.** Do not enable a payment provider until signed event verification and idempotent state transitions are present.
3. **Shared schema lags source.** Neon is through `0035`, while source contains `0036` and `0037`. Some admin usage fields depend on `0036`; rollout requires the authorized migration sequence.
4. **External production state is not verified.** Render health timed out. No authenticated staging browser test or current runtime penetration scan was available.
5. **No full security review.** SSRF, XSS, SQL injection, rate-limit bypass, dependency advisories, backup retention and incident recovery were not exhaustively tested by a specialist.

## Release criteria

- Keep provider secrets in Render's server-side secret manager; never expose their values in browser responses, logs, Git or reports.
- Review dependency/security advisories in CI before merge.
- Authorize migrations and deployment separately; verify health and role restrictions afterward.
- Complete tenant-isolation tests before opening agency/institution access.
- Complete an owner-approved payment sandbox/security review before enabling checkout.
- Continue to withhold research candidates until exact-source reviewer approval and publication audit succeed.

Automated checks do not prove absence of vulnerabilities. See `ULTIMATE_QA_REPORT.md` for exact local test results.
