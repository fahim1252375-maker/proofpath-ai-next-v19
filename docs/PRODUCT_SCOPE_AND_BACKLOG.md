# V30 Product Scope and Backlog

**Audit baseline:** V29 merge `b335744a0ddcba829e206542b09f48d6daafd871`

**Local work branch:** `codex/final-ultimate-product-completion-20261212`

**Scope:** source and checks in this local checkout only; this is not a staging or production readiness statement.

## Current product direction

ProofPath is positioned as evidence-first education intelligence with a student-controlled planning workflow and, later, consent-based agency operations. The product should make source, uncertainty, and next actions visible instead of claiming catalogue size, admission probability, or guaranteed outcomes.

## V30 local work completed in this pass

- Reconciled the current checkout against the V30 PDF's archive claims. The supplied V30 ZIP and separate benchmark artifact were not present in the available Downloads/attachment locations. The current merged source therefore remains authoritative; missing tenancy files were not fabricated or imported from an unknown source.
- Added a source-linked public `/benchmark` page with audience filters, vendor-claim limitations, ProofPath source status, integration readiness, a labeled assumption calculator, and a manual-review enquiry form using the existing endpoint.
- Improved the measured workspace contrast palette and Pathfinder status text. The final Axe/browser results are in `ACCESSIBILITY_REPORT.md` and `TEST_REPORT.md` after the final run.
- Extended the local browser audit to include `/benchmark` and to capture color contrast diagnostics without storing page text.

## Backlog and status

| Area | Status | Next useful work | External boundary |
|---|---|---|---|
| Public benchmark and evidence register | Implemented locally | Refresh links and claims on a dated review cadence | Public pages can change |
| Student command center | Partial | Unify existing persisted profile, saved items, deadlines, applications, budget and Pathfinder into one current-state summary | Requires real test accounts and usage feedback |
| Opportunity explorer and compare | Partial | Consolidate verified filters and field-level source state across categories | Catalogue coverage and source review remain limited |
| Evidence Passport | Partial | Unify field-level source, capture date, hash, reviewer, conflict and freshness in a single public-safe component | Requires schema/data coverage and human source review |
| Pathfinder | Implemented locally; full journey partial | Validate dependencies, accessible mobile alternatives and contextual evidence | No production usage verified |
| Application OS and offer comparison | Partial | Normalize external submission-channel/status events and evidence-backed offer fields | No direct-submit integrations without contracts |
| Agency and institution tenancy | Missing in this checkout | Reconcile the intended V30 migrations/API artifact before implementing tenancy; then add cross-tenant and consent-withdrawal tests | Referenced V30 ZIP unavailable; no shared migration permitted |
| Scholarship/document intelligence | Partial | Expand only where source fields and consent support it | Human verification and privacy review |
| AI/RAG | Implemented foundations; live unverified | Keep published-only retrieval and provider status explicit; evaluate with a labeled set | Credentials, terms, quotas and live QA require owner action |
| Accessibility | Local remediation in progress | Resolve remaining audit findings and manually verify keyboard, zoom and reduced-motion states | Full WCAG conformance needs broader audit |
| Payments and entitlements | Disabled/partial | Provider-neutral sandbox state machine and authorization tests if scoped | Owner/legal/finance approval before any live checkout |
| Release verification | Local only | Run disposable DB, full test/build/browser/security checks and make a new versioned archive | No staging/production verification authorized |
