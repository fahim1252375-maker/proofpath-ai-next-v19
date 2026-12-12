# ProofPath AI V28 completion status

**Date:** 12 December 2026 (Asia/Dhaka)
**Branch:** `codex/v28-ultimate-completion-20261212`
**Scope:** existing product continuation, audit, locally safe implementation, documentation and verification.

Every row has one source-work status. Separate live-provider and staging states are not implied by source completion.

| Workstream | Status | Evidence / remaining boundary |
| --- | --- | --- |
| Existing React/Express/PostgreSQL product and route inventory | COMPLETED | [V28 route inventory](V28_ROUTE_INVENTORY.md); routes were read from `src/App.tsx`. |
| Published university/programme/scholarship explorers and detail pages | PARTIALLY_COMPLETED | Components and routes exist. Connected public tables currently contain 0 rows; no new records or invented assets were added. |
| Research review, append-only decision ledger, import and publication gates | PARTIALLY_COMPLETED | Governance code exists. 71 candidates remain review-required. Actual human decisions and publication are owner/reviewer tasks. |
| Original research archive and manifest reconciliation | COMPLETED | Authoritative ZIP sidecar SHA-256 and embedded 44-file manifest passed. Read-only normalized JSON/CSV preview regenerated under `artifacts/v28-release/research-preview/`; no database write/import/publication. The separate V21 reconstruction remains derivative. |
| Existing discovery adapter | COMPLETED | Tavily adapter is gated and tested with mocks. Terms, quota and live account were not verified; no request made. |
| Current official-source refresh and individual 71-candidate verification | BLOCKED | Requires human field-by-field review and current official sources. The original packet is present, but historical evidence alone does not establish current verification. No approvals fabricated. |
| Cloudflare/OpenAI provider adapters, RAG and read-only MCP | PARTIALLY_COMPLETED | Source and mocked/local tests exist; live keys/provider call not verified. RAG uses PostgreSQL full-text search; pgvector was not added. |
| Persisted 16-stage Pathfinder | COMPLETED | Source uses persisted milestones, chapter map, progress state, retry/error handling and reduced-motion styles. Deployment/browser state remains unverified. |
| Free plan and CRM foundations | PARTIALLY_COMPLETED | Free plan and CRM tables/routes exist. Paid entitlements, billing lifecycle and organization tenant isolation are not implemented. |
| Payment and paid subscription lifecycle | NOT_STARTED | No checkout/provider/webhook, prices, payment approval or paid entitlements. Checkout remains disabled. |
| Transactional email source adapter | PARTIALLY_COMPLETED | Adapter and account flows exist. Resend has no verified domain in connected account; live email not tested. |
| Admin-only integration readiness endpoint and analytics panel | COMPLETED | V28 adds `GET /api/admin/integrations/readiness` and displays email, AI, discovery and payment configuration status in admin analytics. Regression tests cover authorization and synthetic-secret non-disclosure; no provider calls occur. |
| Server tests | COMPLETED | 45 test files, 200 tests passed against disposable `proofpath_test_v27`, including unauthenticated/student denial and sentinel-secret non-disclosure for the V28 endpoint. |
| Typechecks and production build | COMPLETED | Client and server TypeScript checks plus production Vite/server build passed. Vite reports an existing 742.28 kB Three.js chunk advisory; Three.js is emitted separately and dynamically imported. |
| Fresh migration and idempotency rehearsal | COMPLETED | On a newly created disposable local Postgres DB, migrations `0001`–`0037` applied; a second migration run left the ledger at 37. Shared Neon was untouched. |
| Local student/admin/browser and accessibility QA | COMPLETED | 281 checks passed with 0 route failures; 22 accessibility routes had 0 serious/critical violations. Student and admin roles were verified; Student access to admin research review was denied. Ten final screenshots are under `artifacts/v28-release/browser-v2/`, including the new admin readiness panel at mobile and desktop widths. |
| Shared Neon migrations 0036–0037 | BLOCKED | Pending on connected Neon. No migration run. |
| Render deployment of current merged source | BLOCKED | Last observed live SHA predates V26/V27. No deployment performed. |
| Investor plan, financial model, go-to-market, roadmap and pitch outline | COMPLETED | Five assumption-labelled documents under `docs/investor/`; market figures have source links and limits. |
| External staging browser and live provider QA | NOT_VERIFIED | Render `/api/health/readiness` timed out after 12 seconds. Local QA does not prove staging state. No staging change or live provider request was made. |

## V28 local source change

The administrator router now exposes configuration-only integration readiness for email, AI, university discovery and payments. The route is protected by the router’s existing `requireAdmin` guard. It does not return credential values, initiate network calls, or turn checkout on. A regression test checks unauthenticated denial, student denial, admin access and synthetic-secret non-disclosure.

## Deliverables

- [Source reconciliation](V28_SOURCE_RECONCILIATION.md)
- [Route inventory](V28_ROUTE_INVENTORY.md)
- [Research integrity report](V28_RESEARCH_INTEGRITY.md)
- Normalized candidate JSON and CSV are included in the handoff ZIP under `artifacts/v28-release/research-preview/`.
- [Connected-service readiness](V28_SERVICE_READINESS.md)
- [Security and QA report](V28_SECURITY_AND_QA.md)
- [Business plan](investor/BUSINESS_PLAN.md)
- [Three-year financial model](investor/FINANCIAL_MODEL.md)
- [Go-to-market strategy](investor/GO_TO_MARKET.md)
- [Product roadmap](investor/PRODUCT_ROADMAP.md)
- [Investor pitch outline](investor/INVESTOR_PITCH_OUTLINE.md)
- [Release and rollback guide](V28_RELEASE_GUIDE.md)

## Verification evidence

- `npm run typecheck`: passed.
- `npm run test:server`: 45 files and 200 tests passed on local disposable `proofpath_test_v27`.
- `npm run build`: passed client/server typechecks, Vite production bundle and compiled server. Vite emitted a 742.28 kB Three.js chunk advisory; the module is separately emitted and dynamically imported.
- Fresh local disposable migration rehearsal: migrations 0001–0037 applied, then a second run completed with 37 migrations in the ledger.
- Authenticated browser audit: 281 checks passed, zero failures; 22 axe routes had zero serious/critical findings. Student and Administrator identities were synthetic local accounts. The student’s `/app/admin/research-review` UI route was denied.
- Render readiness check: timed out after 12 seconds, so staging health remains unverified.

The final changed-file inventory, commit SHA and release ZIP checksum are recorded after packaging.
