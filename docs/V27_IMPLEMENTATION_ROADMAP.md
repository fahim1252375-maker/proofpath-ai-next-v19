# ProofPath AI V27 — implementation and release roadmap

This roadmap keeps the current React/Express/PostgreSQL architecture and the research-review boundary. Do not treat roadmap work as deployed or as permission to write to shared Neon, change Render, or publish catalogue records.

## NOW — completed in this V27 source branch

1. Reconcile the V27 checkout with merged GitHub source and record the actual staging/database state.
2. Correct the duplicate `/about` route without changing the canonical public evidence page.
3. Add a server-only, feature-flagged Tavily adapter for bounded university search leads. Use a small query set derived from study preferences; include source URLs and retrieval metadata; clearly separate leads from verified catalogue data.
4. Add a student-facing responsive search page with explicit third-party data disclosure and links to the published directory.
5. Add CRM administrator assignment, filters, audit trail and activity history using the existing `crm_leads.assigned_to` field and role controls.
6. Add V27 source audit, route/security matrix, feature status and implementation roadmap documents.
7. Run typechecks, all server tests against a dedicated local disposable database, production build, and local browser/accessibility checks. Final results: 45 server test files/199 tests passed; both typechecks and production build passed; browser audit passed 281 checks across 70 listed routes plus the Student admin-denial check, and 22 axe routes had zero violations.
8. Prepare a V27 release ZIP from tracked source and V27 evidence with a manifest and SHA-256. Preserve prior V26 evidence and exclude workspace credentials/configuration.
9. Push the reviewed feature branch and open a draft PR to `codex/v9-completion-20261208`; completed as draft PR #9. Keep it unmerged and do not deploy without owner approval.

## NOW — owner actions before staging verification

1. Review the V27 feature branch and draft PR. No merge is performed automatically.
2. Approve the impact of V26 migrations `0036` and `0037` before any deployment. Render startup runs migrations; Neon currently records only `0001`–`0035`.
3. Review Tavily’s current service terms/AUP, end-user age handling, query processing and account usage. If accepted, confirm the account is on a free plan with no payment method/paid fallback and enough monthly credits. Then configure `TAVILY_API_KEY` and `UNIVERSITY_DISCOVERY_ENABLED=true` in the staging secret manager. Do not paste a secret into chat.
4. After separately approving a staging deployment, deploy the exact reviewed merge commit, then verify readiness and make a synthetic query. Confirm usage in the provider dashboard. No live query was made during this execution.
5. Local synthetic Student and Administrator browser checks are complete. Separate staging-account checks remain pending if staging validation is later approved; do not share credentials in chat.
6. Verify Resend sending-domain authentication and transactional webhooks before enabling production account email. No message has been sent.

## STAGING VERIFICATION — after owner approval

1. Reconcile source branch, merge commit, Render deployment SHA, and `schema_migrations` ledger after owner approval.
2. Verify public and authenticated route response, loading/empty/error states, CSRF, role authorization and published-only catalogue visibility.
3. Check the student discovery page at 360, 390, 768, 1024, 1280 and 1440 px. Confirm it uses only subject/degree/country terms and every result remains an unverified lead.
4. Check administrator CRM assignment and audit history; confirm a Student cannot read or mutate the CRM.
5. Run axe checks, full test suite and production build; archive exact logs and screenshots.

## FUTURE_ROADMAP

- Persist live discovery leads into a private candidate workflow only after explicit product and data-governance review. Reuse existing source manifests, field-level evidence, duplicate detection and publication gates; do not treat search rank as verification.
- Add provider-wide usage accounting or another shared quota mechanism before broader user access. The current limit is per application process/account, not proof of the provider account’s overall spend/quota.
- Finish whole-site design-token migration, localized accessibility review and automated authenticated visual regression coverage.
- Add richer agency/university tenant models only after a validated pilot and privacy/security review.
- Add real paid subscriptions only after owner-approved prices, merchant agreements, signed webhook verification, idempotent billing lifecycle, refunds and server-side entitlement guards.
- Reconsider embeddings/pgvector only if measured full-text retrieval misses documented user needs and a privacy/cost evaluation supports the change.

## NOT_REQUIRED for V27

- Creating a new React/Framer project, replacing the current app, or introducing a second design system.
- Broad crawling, CAPTCHA bypass, login/paywall collection, continuous crawler jobs, graph databases, 3D-heavy UI or autonomous publication.
- Real checkout, fabricated subscription prices, automatic approval of research candidates, direct production writes, or public release of unverified data.
