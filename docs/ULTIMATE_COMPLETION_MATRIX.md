# ProofPath AI — Ultimate completion matrix

Statuses describe evidence at the end of this local completion pass. “Completed” means implemented and locally verified; it does not imply staging or production operation.

| Category | Status | Evidence and remaining work |
| --- | --- | --- |
| Research verification | PARTIALLY_COMPLETED | Batch integrity and private staging verified. 71/71 candidates remain review-required; 813/813 lineage rows remain human-review-required. Human official-source review is outstanding. |
| University/programme/scholarship catalogue | PARTIALLY_COMPLETED | Directory, detail, search/filter and relationship code exists. Connected published counts are 0/0/0, so populated-catalogue behavior has not been proven live. |
| AI provider | PARTIALLY_COMPLETED | Cloudflare and OpenAI adapters, status gates, limits and local/mock tests exist. No live provider call or account/quota verification occurred. |
| RAG | PARTIALLY_COMPLETED | PostgreSQL full-text retrieval is grounded in published records with source metadata. No live RAG benchmark against a populated catalogue was run; pgvector was not justified or added. |
| MCP | COMPLETED (source/local tests) | Authenticated read-only published-catalogue tools and argument validation exist; tests cover the local tool boundary. No external client session was tested. |
| Student experience | PARTIALLY_COMPLETED | Persisted applications, Pathfinder, budgets, documents, writing, comparison, notifications and Copilot routes exist; local route QA passes. Live data and user study remain absent. |
| 3D design | PARTIALLY_COMPLETED | Three.js atlas/orbital modules and reduced-motion/static styles exist. Browser route checks pass; the 742.28 kB minified Three.js chunk advisory remains. |
| Commercial SaaS | PARTIALLY_COMPLETED | Permanent Free plan, proposed unpriced tiers, CRM, inquiries, analytics and usage records exist. Paid entitlements, checkout, billing lifecycle and invoices are not live. |
| Agency/institution tenancy | NOT_STARTED | Existing `organizations` table is not a tenant-membership model. No cross-tenant isolation proof exists. Keep these plans non-operational. |
| Security | PARTIALLY_COMPLETED | Session, CSRF, role checks, rate limits and regression tests exist. No penetration test, full tenant test or external security review was performed. |
| Accessibility | PARTIALLY_COMPLETED | Automated axe checks in the documented run reported no violations on tested routes/tags. This is not a full WCAG 2.2 AA or assistive-technology audit. |
| Responsive | COMPLETED (tested route set) | Authenticated local browser suite checks specified widths on responsive routes. It is not a manual device lab test. |
| Performance | PARTIALLY_COMPLETED | Production bundle builds; initial client bundle and Three.js chunk sizes recorded. No load test or production latency measurement. |
| Email | BLOCKED | Source adapter and account flows exist; Resend returned no domains. No test email sent. |
| Deployment | BLOCKED | Render remains on SHA `d0aefcd4bf42c4327f32f4d9440c7cbf1c05a68e`; current staging health endpoints timed out. No deployment was started. |
| Database | PARTIALLY_COMPLETED | Local disposable DB has migrations through `0037`; connected Neon ledger remains at `0035`. Migrations `0036`/`0037` await owner approval. |
| Investor readiness | COMPLETED (documents) | V28 business plan, financial model, GTM, roadmap and pitch outline are retained. Financial figures are assumptions, not actual traction. |

## Overall engineering estimate

**Approximately 64% of the requested engineering scope is implemented and locally verified.** This is a workstream-weighted estimate across the requested research, catalogues, AI/RAG/MCP, student workflows, design, commercial/tenancy, security/accessibility, integrations and deployment—not a count of routes, files or mockups. Live research approval, populated public records, tenant isolation, payment and provider operation remain major unfinished areas. The requested 90–95% target was not reached and is not represented as achieved.
