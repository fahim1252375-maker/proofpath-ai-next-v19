# ProofPath AI V27 — execution and verification report

**Date:** 12 December 2026 (Asia/Dhaka)
**Branch:** `codex/live-university-intelligence-20261212`
**Base source:** `c667a4319a7d4544f2d14b49b464d3241ee48388` (`codex/v9-completion-20261208`)
**Release state:** source and local QA complete; draft PR #9 is open with GitHub CI in progress at the time of this report update. It is not merged or deployed.

**Pull request:** [#9 — V27 university discovery and commercial workflow completion](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/9)

## V27 source changes

- Added the authenticated Student route `/app/discover-universities` and a provider-neutral, server-side Tavily search adapter. The page sends only subject, degree level and up to three country codes; it does not send student identifiers, grades, CVs or uploaded files. Searches are bounded to 3–6 query variants, five results per query, at most 15 displayed results, two discovery requests per account per hour and an eight-second provider timeout.
- Marked every result `unverified_lead` and `not_a_catalogue_record`. Results include original URLs and retrieval metadata, remain transient, and cannot approve, import or publish catalogue data. The provider is disabled unless `UNIVERSITY_DISCOVERY_ENABLED=true` and a server-side `TAVILY_API_KEY` are configured.
- Added CRM administrator assignment, assignee filtering and clearing. Assignment is limited to current administrators and is written with a timeline event and audit record inside the existing transaction. Existing contact replies remain manual.
- Removed the duplicate `/about` route, preserving the canonical public page.
- Added automated adapter/integration tests, responsive-page styling, route/browser audit coverage, and V27 audit, status, roadmap and release documentation.

No dependency or SQL migration was added. V27 CRM work uses existing schema fields and requires the already-existing V26 migration `0037` in a deployed database.

## Verification results

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run typecheck:server` | Passed |
| `npm run test:server` | Passed — 45 test files, 199 tests |
| `npm run build` | Passed — client and server production builds |
| Browser audit | Passed — 281 checks, zero failed routes; 70 listed routes plus the Student admin-denial check |
| Responsive checks | Passed at 360, 390, 768, 1024, 1280 and 1440 px for selected public, Student and admin pages; remaining listed routes checked at 390 and 1440 px |
| Accessibility | 22 axe routes; zero violations |
| Authentication | Synthetic local Student and Administrator roles verified; Student admin route denied and admin API returned HTTP 403 |
| Discovery safe fallback | Verified while provider was disabled; no live provider query was made |
| Browser script syntax / `git diff --check` | Passed |

The production build reports the existing large `three.module` chunk at 742.28 kB, above Vite’s 500 kB advisory threshold. The build still succeeds; chunk optimization is future work.

The browser run used synthetic accounts in the dedicated local database `proofpath_test_v27`, hosted by the existing loopback-only test container on port `55440`. A separate database was used because the pre-existing local test database had a mismatched migration ledger/schema. The dedicated database had all 37 repository migrations applied. Neither test nor browser activity used Neon.

Eight screenshots and the machine-readable results are in `artifacts/v27-release/browser/`, including the admin research-review page and university discovery page at 390 and 1440 px. The browser matrix checks each listed route, but it does not test every route at all six widths or exhaustively cover alternate themes.

## Connected-service and data status

- **GitHub:** PR #8 is merged. After local verification, V27 branch `codex/live-university-intelligence-20261212` was pushed at `8e51c6a89459408d3a94100a6492520a6316d091`, and draft PR #9 was opened to `codex/v9-completion-20261208`. CI was still running when this report update began.
- **Render:** staging service `proofpath-atlas-staging-onma` was read-only inspected. Its configured branch is `codex/v9-completion-20261208`, auto-deploy is off, and its latest reported deployment was `d0aefcd4bf42c4327f32f4d9440c7cbf1c05a68e`, before merged V26 and V27. A staging readiness request timed out without a response. No deployment was performed.
- **Neon:** read-only inspection found 91 tables and migrations `0001`–`0035`; V26 migrations `0036` and `0037` are unapplied. No shared database write or migration was performed. Render startup applies migrations, so deployment needs an explicit owner review/approval of those existing migrations.
- **Tavily:** no API key was configured, no request was made, and the feature remains off. Provider plan/quota and owner acceptance of current terms, student-age requirements and data handling are unverified.
- **Resend:** read-only domain inspection returned no sending domains. No email was sent; live delivery is unverified.
- **Figma / Framer:** no Figma design file was edited; no ProofPath Framer project was returned by search. The existing React app and design tokens remain the source of truth.
- **Research:** no candidate was staged, approved, imported or published by V27 work.

## Owner actions remaining

1. Review the draft PR and decide whether to merge.
2. Review existing V26 migrations `0036` and `0037` before approving any Render staging deployment.
3. If live university discovery is wanted, review Tavily terms, account plan/quota and student data handling; then configure its key and enable the feature flag through the staging secret manager. Do not send secrets in chat.
4. If staging verification is wanted, approve a deployment and provide a controlled test-account procedure; then verify the exact deployed SHA, readiness, role access and provider behavior.
5. Configure/verify a sending domain and email webhooks before enabling live Resend delivery.

Commercial billing, paid entitlements, institutional tenancy, autonomous crawling, pgvector, and catalogue publication of discovery leads remain out of scope or future work. No prices, research facts, approvals or catalogue records were fabricated.
