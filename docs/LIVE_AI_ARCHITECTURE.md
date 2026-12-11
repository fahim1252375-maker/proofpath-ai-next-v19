# Live AI, retrieval and catalogue tools

## OpenAI Responses adapter

The server supports `AI_PROVIDER=openai`, `AI_MODEL` (or `OPENAI_MODEL`) and a server-side `AI_API_KEY` (or `OPENAI_API_KEY`). `AI_BASE_URL` defaults to the OpenAI API. Secrets are read only in the server process and are never returned by readiness or Copilot status routes. When provider configuration is incomplete, the adapter remains disabled and the deterministic Copilot remains available.

The Responses adapter supports streaming, structured output, optional embeddings, bounded timeouts/retries and provider error mapping. Student Copilot requests are authenticated, CSRF-protected and limited per user by `COPILOT_REQUESTS_PER_MINUTE`. Completed and failed invocations record model, token usage, estimated cost when configured, status and a safe error code in `ai_usage_events`; request text and API keys are not included in that ledger.

For staging, configure the provider in the Render Environment UI. Set the provider and owner-selected model, then add the API key as a secret. Save/deploy only after the application changes have been merged and reviewed. Verify `/api/health/readiness` reports `ai.liveInvocation: true`, then make a real Student Copilot request and verify its citations and usage event. Do not paste keys into chat or commit them to source control.

## PostgreSQL retrieval

Grounded Copilot retrieves from published university, academic programme, scholarship and opportunity records. The university, programme and scholarship searches use PostgreSQL `to_tsvector` / `websearch_to_tsquery` ranking and require a permitted official source reference. Results carry the source URL, title, checked date, freshness/verification state and retrieval timestamp/rank. Unpublished candidates and reviewer evidence are excluded. Scholarships include an explicit deadline state; a future or missing date is not described as an open cycle.

The current schema has no `pgvector` extension or vector column. Full-text search is appropriate for the current catalogue size and avoids an unneeded extension, embedding backfill and database migration. The adapter's optional embeddings endpoint is not used by this retrieval path.

## Authenticated MCP catalogue tools

The application JSON-RPC endpoint is `POST /api/mcp`. It requires the existing authenticated session and CSRF cookie/header pair, applies `MCP_REQUESTS_PER_MINUTE`, and exposes only read-only public catalogue tools. It supports current stateless MCP `2026-07-28` discovery and per-request version metadata/routing headers, plus the `2025-11-25` initialize handshake for older clients:

- `search_universities`
- `get_university_details`
- `search_programmes`
- `compare_programmes`
- `search_scholarships`

Tool results contain published records only, permitted official source references and retrieval metadata. Programme comparisons preserve the original tuition currency and period. The local `mcp:stdio` command shares the published-catalogue tools for development, supports both protocol eras and does not read research-preview files. The HTTP endpoint is the authenticated application integration.

Grounded Copilot invokes the same university, programme and scholarship search tools before assembling its prompt. It sends only published catalogue facts and official source references to the model and attaches those references to the answer. It does not pass reviewer notes, private audit metadata, unverified candidate records or another student's workspace data.
