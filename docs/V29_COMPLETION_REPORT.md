# ProofPath AI V29 checkpoint report

**Audit date:** 12 December 2026 (Asia/Dhaka)  
**Feature branch:** `codex/v29-live-product-completion-20261212`  
**Starting commit:** `139fb69dcaa55ef02a7826308453999e5e201395` (merged V28 baseline)  
**Target:** `codex/v9-completion-20261208`

## Repository and baseline verification

- The working tree was clean at the start. The local feature branch began at the exact local `origin/codex/v9-completion-20261208` commit, which is the V28 PR #10 merge.
- GitHub could not be queried: the installed `gh` account token is invalid and the sandbox could not resolve `api.github.com`. This verifies the local remote-tracking baseline, not the current remote branch tip or open-PR state.
- The historical V28 research preview was read locally and its archive checksums still match. It contains 71 candidate records, 9 source artifacts, 813 lineage rows, 161 quality findings and 52 unresolved items. All 71 records remain `review_required`, labelled `candidate; not fully verified`, and `import_ready=false`; all 813 lineage rows remain `human_review_required`. Two NUS records remain quarantined. These are local artifact facts; connected Neon was not queried in V29.
- The V28 connected-service report records migrations 0036 and 0037 pending on shared Neon. No shared database was contacted or changed in this checkpoint.

## V29 source changes

- Replaced the dashboard's fixed discovery CTA with a deterministic next action derived from the signed-in user's profile completion, first open dated task, saved opportunities and application count. Each branch links to the relevant existing workflow and explains the reason.
- Added four unit cases covering profile-first guidance, task priority, empty shortlist discovery and application planning.
- Aligned public Atlas and authenticated workspace color tokens with the requested midnight navy, deep indigo, electric teal, warm ivory and champagne palette. Reduced-motion CSS remains in place.
- Fixed a mobile homepage overlap between the illustrative route note and dashboard preview card at 390 px; the hero stage now has enough vertical room for both.
- Captured public homepage screenshots at 1440 px and 390 px. No dashboard screenshot was captured because dashboard data requires an authenticated database-backed session.

## Verification results

| Area | Result |
| --- | --- |
| Client and server TypeScript checks | PASS via `npm run build` |
| Production client/server build | PASS. Vite still reports the existing 742.28 kB Three.js chunk advisory. |
| Dashboard next-action unit test | PASS: 1 file, 4 tests |
| Full server test suite | INCOMPLETE: 26 of 45 files passed; 119 tests passed and 1 failed. Eighteen database-backed suites could not initialize because `DATABASE_URL` is absent. The remaining route test failed to bind `127.0.0.1` with `EPERM` in the sandbox. No shared or disposable database was configured in this checkout. |
| Public homepage browser smoke check | PASS at 390 px: one main landmark, expected page heading, document width matched viewport (no horizontal overflow), and hero stage measured 340 px after the overlap fix. A missing favicon request returned 404. |
| Screenshot evidence | [1440 px homepage](evidence/v29/home-desktop-1440.png), [390 px homepage](evidence/v29/home-mobile-390.png) |
| Accessibility, student/admin sessions, Pathfinder, dashboard and populated catalogue browser QA | NOT RUN in V29. The V28 browser evidence is historical and does not verify the V29 source. |
| Shared Neon, Render staging, live providers and production | NOT VERIFIED; no writes, deploys, provider calls, emails or payments were made. |

## Honest scope status

The V28 source already contains substantial foundations, including the 16-stage persisted Pathfinder, research review/import/publication gates, full-text grounded retrieval, published-only catalogue/MCP paths, student application/document workflows and admin CRM operations. V29 did not repeat those features.

This checkpoint does **not** make the requested 90–95% end state. As a rough engineering estimate across the full V29 request, source implementation is about **35%**: much of the core application exists, while current evidence verification, paid entitlements, tenant isolation, payment lifecycle, comprehensive admin operations and launch verification remain incomplete. Local verification is about **25%** of the requested QA scope: the build and focused regression pass, but the full database-backed, role, accessibility and responsive matrix was not completed. Staging is **0% verified**, live-provider operation is **0% verified**, and production is **0% verified**. These are estimates of this request's coverage, not a product readiness or release certification.

| Requested area | V29 status |
| --- | --- |
| Current-source review and publication | Workflow foundations exist; none of the 71 candidates were newly verified, approved, imported or published. |
| AI/RAG/MCP | Adapters and grounded retrieval exist in source; no provider was called and no live quota was confirmed. |
| Student experience | Existing dashboard and Pathfinder remain; dashboard next-action logic and palette were improved. Application OS remains partial. |
| Design system | Homepage and workspace palette aligned; no full visual transformation of every route was performed. |
| Commercial SaaS | Free plan and CRM foundations exist. Paid entitlement enforcement, org tenancy/isolation and billing lifecycle remain incomplete. |
| Operations and launch | Build evidence exists. Staging, production, deployment, live email, live AI, live discovery and payment remain unverified. |

## Owner actions before launch

1. Restore GitHub CLI authentication and network access, fetch the target branch, push `codex/v29-live-product-completion-20261212`, and open a draft PR against `codex/v9-completion-20261208`. The current shell cannot perform these actions because GitHub returned DNS failure and `gh auth status` reports an invalid token.
2. Approve a staging-only rehearsal plan for shared Neon migrations 0036–0037 and an exact Render staging deployment SHA. No migration or deployment is authorized by this report.
3. Assign a human reviewer to verify current official sources field by field, reconcile the NUS conflicts and historical relationship discrepancies, and explicitly decide any approval/import/publication. All candidate records remain private until then.
4. Provide or verify owner-controlled Cloudflare, Tavily, Firecrawl/Apify and Resend account configuration and terms before separately authorizing any live request or email test. No paid provider use is proposed.
5. Decide commercial plan entitlements, organization roles, payment provider, prices, taxes, refunds and terms before enabling paid plans or sandbox callbacks.
6. Provide an isolated local PostgreSQL test database for rerunning database-backed tests, migration rehearsals and authenticated student/admin browser QA. Do not substitute shared Neon.

## Preserved evidence

The original research archive, historical V21 release ZIP and checksum, prior reports and V28 evidence were not modified or deleted. V29 screenshots are stored under `docs/evidence/v29/`. The V29 source package and checksum are generated separately as `release/proofpath-ai-v29-20261212.zip` and `.sha256`.
