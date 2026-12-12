# ProofPath AI — product roadmap

**Directional roadmap · 12 December 2026 · sequencing is conditional; dates are not commitments**

## Product principles

Trust before breadth; evidence before publication; human approval before catalogue release; security before convenience; build from measured student needs; no paid or live-provider claims without real verification.

## Roadmap and gates

| Stage | Focus | Exit evidence | Owner gate |
| --- | --- | --- | --- |
| 0. Source and release integrity | Preserve the verified original 44-file archive, reconcile remaining mapping discrepancies, preserve all review artifacts | SHA-256 and manifest comparison; independent count reconciliation | Owner decides disputed historical mappings and any additional source revisions |
| 1. Evidence-backed catalogue | Human-review a narrow cohort; correct entity/source association; close unresolved conflicts | Field-level evidence, current URLs, reviewer decisions, quality findings, duplicate resolution | Genuine reviewer decisions; separate import/publication approval |
| 2. Student workflow validation | Observe search, compare, save, Pathfinder and application planning | Consented usability sessions, task outcomes and defect fixes | Approve test cohort and data/consent approach |
| 3. Staging release validation | Rehearse migrations and deploy exact source to staging | Migration rehearsal, role tests, accessible route pass, logs and rollback evidence | Separate Neon migration and Render deployment approval |
| 4. Provider validation | Verify email domain, AI quota/terms, discovery service terms | Controlled test evidence, cost limits, privacy review, failure/abuse tests | Owner enters secrets in provider consoles and approves calls |
| 5. Commercial readiness | Define plan entitlements and customer support; implement tenant boundaries | Threat model, authorization tests, data isolation proof, written policies | Approve prices, tax/refund, merchant and contract terms |
| 6. Payment sandbox | Integrate one selected provider using signed, idempotent callback validation | Synthetic transactions and replay/failure tests, no live money | Merchant account and sandbox credentials approved |
| 7. Paid pilot | Limited paid plan, support and reconciliation | Real retention, refund, cost and support data | Owner/legal/finance approval of a live pilot |
| 8. Expand scope | Add destinations/segments only with maintained sources | Source freshness and user-value targets sustained | Approve each new data domain and partner workflow |

## Technical backlog from the current audit

- V29 checkpoint: account-derived dashboard action and V29 palette are implemented; focused unit checks and production build pass. The full test suite needs an isolated local PostgreSQL URL; homepage only received a 390 px smoke check. See [V29 completion report](../V29_COMPLETION_REPORT.md).
- Restore GitHub access and open the V29 draft PR before requesting owner review of a concrete diff.
- Extend the dashboard’s account-scoped signals only from real saved records, tasks, application and document data; capture authenticated browser and accessibility evidence.
- Run local route and role QA on the current merged branch, then staging QA only after migration/deploy approval.
- Surface the admin-only integration status endpoint in an administrator operations view if owner workflow research supports it.
- Implement actual plan entitlements and tenant/workspace boundaries before exposing agency or institution access.
- Add event instrumentation for search, comparison, milestones, retention and conversion with privacy review.
- Implement payment only after selecting an eligible provider and approving price, tax, refund and webhook contract.
- Configure the transactional email sender only after domain verification and owner-controlled testing.
- Keep RAG on full-text search until measured recall failure justifies embeddings/vector extension and its cost/migration.

## Non-goals without evidence

No auto-approval, autonomous publishing, fake rankings, scraping without permission, large-scale crawling, paid billing, or institutional tenant access based on UI-only role checks. Do not add pgvector, Cloudflare edge resources, object storage, or Framer pages solely to satisfy a checklist.
