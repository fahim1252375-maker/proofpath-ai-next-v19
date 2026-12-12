# ProofPath AI — Ultimate AI architecture and readiness

## Existing source architecture

- **Provider abstraction:** existing Cloudflare Workers AI and OpenAI adapters; provider selection is server-side and configuration-gated. OpenAI is not an automatic paid fallback. The configuration-only admin endpoint reports status without returning secrets or making a provider request.
- **Limits and logs:** request rate limits and AI usage persistence exist. Cloudflare neuron reservation/quota support is in migration `0036`; the connected Neon schema is still at `0035`, so this capability is not yet present there. The admin UI now surfaces the protected aggregate usage API where its schema is available.
- **Grounding:** Copilot retrieves published catalogue information and source references before generation. Candidate/reviewer materials are excluded. Missing evidence is not treated as a verified fact.
- **RAG:** PostgreSQL full-text search is the current retrieval strategy. There is no pgvector extension or embedding column. With no published catalogue rows, meaningful live relevance and citation quality cannot be measured. A vector migration/backfill is not justified by the current dataset.
- **MCP:** authenticated HTTP JSON-RPC tools use the published-only catalogue handlers. The exposed source tools are `search_universities`, `get_university_details`, `search_programmes`, `compare_programmes` and `search_scholarships`. Student-private/admin-review data is not exposed by these tools.

## New admin usage panel

The Admin Analytics readiness panel now shows existing 30-day aggregate usage fields: request/error counts, input/output tokens, provider-reported neurons, provider/model/status rows, and OpenAI application-estimated cost where present. It does not display individual user identity. Cost is explicitly labelled as estimated; provider billing is not reconciled. The API is protected by administrator authorization and covered by a role regression test.

## Current live status

No live LLM, embeddings, search, email or external MCP call was made. Render health endpoints timed out during read-only verification. A configured environment variable alone does not establish that an account is eligible, a quota is available, a model is accessible or an invocation succeeds. Resend has no connected sending domain. No paid fallback is enabled.

## Owner-controlled activation

1. Confirm Cloudflare account plan, model terms, account-wide daily headroom and any paid-billing setting.
2. Configure server-side Cloudflare values through Render secret management; do not paste them into chat or source.
3. Review and authorize the exact pending migration(s), then separately approve an exact staging deployment SHA.
4. Verify readiness after deployment and make one owner-approved Student request. Confirm citations against official published rows, usage recording and provider-side quota. Do not send private reviewer data or documents.
5. Enable OpenAI only as an explicit owner-selected provider with cost controls; it remains optional.

No model quality, retrieval precision/recall, citation correctness or unsupported-claim rate is asserted without a populated evaluation corpus and actual evaluation run.

The repository evaluator was invoked in this pass and returned `BLOCKED_MISSING_RETRIEVAL_DATASET_OR_LABELS`: the original Slice 6.2 CSV and versioned golden, held-out and development labels are missing. The candidate review packet was not treated as a substitute. The report has `scores: null`; a new status artifact was written without database writes, imports or publication.
