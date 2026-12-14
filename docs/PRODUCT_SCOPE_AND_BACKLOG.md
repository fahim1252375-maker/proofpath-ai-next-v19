# V30 Product Scope and Backlog

**Audit baseline:** V29 merge `b335744a0ddcba829e206542b09f48d6daafd871`

**Local work branch:** `codex/final-ultimate-product-completion-20261212`

**Scope:** source and checks in this local checkout only; this is not a staging or production readiness statement.

## Current product direction

ProofPath is positioned as evidence-first education intelligence with a student-controlled planning workflow and, later, consent-based agency operations. The product should make source, uncertainty, and next actions visible instead of claiming catalogue size, admission probability, or guaranteed outcomes.

## V30 local work completed in this pass

- Verified the historical V30 ZIP from the separate local Git ref `codex/v30-global-completion-20261212`: SHA-256 `c1013769722d1faa379fea3029b22fe1386f485fe9c2a985d31b81bb5c87a532` matches its sidecar and `unzip -t` passes. It was not used as the working checkout. Its workspace migrations 0038/0039 differ from this branch's local definitions; combining branches requires a schema decision and migration reconciliation.
- Added a source-linked public `/benchmark` page with audience filters, vendor-claim limitations, ProofPath source status, integration readiness, a labeled assumption calculator, and a manual-review enquiry form using the existing endpoint.
- Improved workspace contrast and Pathfinder status text, and extended browser QA for `/benchmark` and authenticated workspace flows.
- Added authenticated workspace membership/invitation UI, role and assignment controls, scoped student consent with an append-only membership-bound ledger, restricted summaries and audit events. The organization remains unverified; there is no user-facing adult age-assurance flow.
- Added a public-safe Evidence Passport to published catalogue detail pages with stored field evidence, source/publisher, review/freshness dates, source hashes where captured, and explicit conflict-status limits. Internal reviewer IDs and notes remain private.
- Final local verification: 48 test files / 211 tests, production build, 39 migrations plus two no-op reruns, 295 browser checks, 25 Axe routes and zero production dependency vulnerabilities. Reports and screenshots are linked from the completion report.

## Backlog and status

| Area | Status | Next useful work | External boundary |
|---|---|---|---|
| Public benchmark and evidence register | Implemented locally | Refresh links and claims on a dated review cadence | Public pages can change |
| Student command center | Partial | Unify existing persisted profile, saved items, deadlines, applications, budget and Pathfinder into one current-state summary | Requires real test accounts and usage feedback |
| Opportunity explorer and compare | Partial | Consolidate verified filters and field-level source state across categories | Catalogue coverage and source review remain limited |
| Evidence Passport | Verified locally with coverage limits | Expand source hash coverage, add a correction-report workflow, and implement a public conflict model only after governance review | Requires human source review; conflict status is not currently modeled |
| Pathfinder | Implemented locally; full journey partial | Validate dependencies, accessible mobile alternatives and contextual evidence | No production usage verified |
| Application OS and offer comparison | Partial | Normalize external submission-channel/status events and evidence-backed offer fields | No direct-submit integrations without contracts |
| Agency and institution tenancy | Local foundation implemented | Add verified-organization onboarding, actual age assurance, role-specific operational queues and privacy-safe institution analytics | Historical V30 migration definitions differ; reconcile before combining branches; owner/legal/security review and shared migration approval required |
| Scholarship/document intelligence | Partial | Expand only where source fields and consent support it | Human verification and privacy review |
| AI/RAG | Implemented foundations; live unverified | Keep published-only retrieval and provider status explicit; evaluate with a labeled set | Credentials, terms, quotas and live QA require owner action |
| Accessibility | Verified by local automated checks | Run manual keyboard, screen-reader, zoom/reflow and reduced-motion review | Axe does not certify WCAG conformance |
| Payments and entitlements | Disabled/partial | Provider-neutral sandbox state machine and authorization tests if scoped | Owner/legal/finance approval before any live checkout |
| Release verification | Local only | Review the local branch and reconcile migration definitions before any PR or deployment | No push, PR, staging or production verification authorized |
