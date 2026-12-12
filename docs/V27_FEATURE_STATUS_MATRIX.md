# ProofPath AI V27 — feature status matrix

**As of 12 December 2026.** Status values describe source versus live service separately. `COMPLETED` means code exists and the stated local checks passed; it does not imply deployment, provider setup or catalogue publication.

| Feature | Priority | Source | Local verification | Staging/provider | Production |
| --- | --- | --- | --- | --- | --- |
| Public university, programme and scholarship catalogue | NOW | `COMPLETED` | Existing tests plus V27 route, responsive and accessibility audit passed | `NOT_VERIFIED` (Render is pre-V26) | `NOT_VERIFIED` |
| Private research review, field evidence and controlled publication | NOW | `COMPLETED` foundations | Existing review/security tests; no reviewer decision or publication made | `NOT_VERIFIED`; staging has migrations only through `0035` | `NOT_VERIFIED` |
| Student university discovery | NOW | `COMPLETED` as gated source implementation | Adapter/integration tests and disabled-provider browser fallback pass; no provider call | `BLOCKED` pending owner terms/quota review and server key; feature flag defaults off | `NOT_STARTED` |
| University discovery candidate-to-review import | NOW | `PARTIALLY_COMPLETED`; live leads are transient and never catalogue records | Search outputs explicitly label unverified leads | `NOT_VERIFIED` | `NOT_STARTED`; owner-controlled intake/publication remains separate |
| Official-source acquisition and evidence lifecycle | NOW | `COMPLETED` source safeguards | Existing source-acquisition/integrity tests | `NOT_VERIFIED` | `NOT_VERIFIED` |
| Deterministic eligibility and explainable catalogue matching | NOW | `COMPLETED` | Existing matching/integration tests | `NOT_VERIFIED` | `NOT_VERIFIED` |
| LLM provider adapters (Cloudflare and OpenAI) | NOW, conditional | `COMPLETED` in local source | Mocked provider/quota tests | `NOT_VERIFIED`; current Render SHA predates this code | `NOT_VERIFIED` |
| PostgreSQL full-text RAG with permitted source references | NOW | `COMPLETED` | Existing retrieval and grounding tests | `NOT_VERIFIED`; old staging deployment | `NOT_VERIFIED` |
| Authenticated published-only MCP | NOW | `COMPLETED`; five read-only catalogue tools | Existing MCP HTTP/stdio tests | `NOT_VERIFIED` on current staging | `NOT_VERIFIED` |
| CRM lead assignment, activity and follow-up | NOW | `COMPLETED` in V27 source | Admin assignment and role rejection integration test passed on isolated local DB; admin route passed browser audit | `NOT_VERIFIED`; requires V26 migrations `0037` | `NOT_VERIFIED` |
| Student free plan and proposed paid-plan schema | NOW | `COMPLETED` foundation; no paid entitlements/checkout | Existing commercial tests | `NOT_VERIFIED`; `0037` is not applied to Neon | `NOT_VERIFIED` |
| Real business/product analytics | NOW | `PARTIALLY_COMPLETED`; measured counts exist, event gaps documented | Existing commercial integration test | `NOT_VERIFIED` | `NOT_VERIFIED` |
| Transactional email | NOW, conditional | `PARTIALLY_COMPLETED`; provider adapters and account flows exist | Mocked provider tests | `BLOCKED` for live email; no Resend domain found and no sending was attempted | `NOT_VERIFIED` |
| Cobalt/Jade/Porcelain design foundation | NOW | `COMPLETED` for semantic tokens; legacy migration remains partial | Typecheck/build and route QA | `NOT_VERIFIED` on deployed source | `NOT_VERIFIED` |
| Screenshots and whole-site authenticated/accessibility matrix | NOW | `COMPLETED` for the V27 route/width matrix | 281 route checks; 22 axe routes with zero violations; Student and Administrator roles verified; V26 artifacts preserved | `NOT_VERIFIED` | `NOT_VERIFIED` |
| Tavily live search provider | NOW only if owner accepts terms and current free quota | Adapter `COMPLETED`; provider setup `NOT_STARTED` | Mocked requests only | `BLOCKED`; no account key/plan verification | `NOT_STARTED` |
| Premium billing, checkout, refunds and paid entitlement activation | FUTURE_ROADMAP | `NOT_STARTED` by design; no prices or provider webhooks | Not required for V27 | `NOT_STARTED` | `NOT_STARTED` |
| Agency/university tenant workspaces and student roster | FUTURE_ROADMAP | `NOT_STARTED` | Not required for V27 | `NOT_STARTED` | `NOT_STARTED` |
| Continuous broad web crawler, pgvector/graph retrieval, autonomous agents | FUTURE_ROADMAP | `NOT_STARTED` | Not justified by current verified catalogue size | `NOT_STARTED` | `NOT_STARTED` |
| Separate Framer marketing site or new Figma design file | NOT_REQUIRED | Existing React site/design tokens are source of truth | No duplicate site/design artifact created | Framer project not found; Figma connected only | `NOT_REQUIRED` |

## V27 implementation boundary

The discovery adapter does not mark a university or programme verified, infer an admission decision, write to the research queue, update a public catalogue, read reviewer data, fetch third-party pages, or send a user’s CV/profile identifiers to the search provider. It requires both the explicit feature flag and server-side `TAVILY_API_KEY`; there is no automatic paid fallback. The current account’s free-plan state, monthly credits and terms acceptance are not verified.

No migration was added by V27. Staging’s database still lacks V26 migrations `0036` and `0037`, and deploying the current merged source would trigger the project’s startup migration command. Keep deployment blocked until the owner reviews and approves the database changes.
