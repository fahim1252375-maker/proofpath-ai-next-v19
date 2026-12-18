# Live AI, retrieval and catalogue tools

## Optional Cloudflare Workers AI adapter

Cloudflare Workers AI is an implemented server-side adapter, not the current staging provider. Configure `AI_PROVIDER=cloudflare`, `AI_MODEL=@cf/zai-org/glm-4.7-flash`, `CLOUDFLARE_ACCOUNT_ID` and the server-side `CLOUDFLARE_API_TOKEN` only after an owner reviews provider terms and quota. The adapter uses the account-scoped OpenAI-compatible Chat Completions endpoint, not the Responses API. It supports SSE streaming, tool-call parsing, JSON mode with application-side schema validation, bounded retries/timeouts and usage metadata. Credentials are never returned to the browser or included in logs.

The provider status stays disabled unless all required values are present and the model matches the reviewed free-plan model. The app reserves a conservative neuron estimate against a 10,000-neuron UTC daily cap in `ai_daily_neuron_usage`, records token and neuron usage in `ai_usage_events`, and retains a reservation if the provider did not return a reliable usage count. Cloudflare free-quota error `3036` is not retried and returns a retry-after-midnight-UTC message; capacity error `3040` remains retryable. Catalogue tool names and arguments are allow-listed and validated through the existing published-only MCP executor. The Copilot sends only retrieved published data and permitted official sources to the provider.

Cloudflare usage caps are account-wide. The application ledger accounts for ProofPath requests only; it cannot see inference made by other Cloudflare products or independently verify the account's billing plan. Before enabling live calls, the owner must confirm the Cloudflare Workers Free plan is active, paid billing is not enabled, and any other Workers AI use leaves adequate daily headroom. Do not upgrade or enable paid billing as a quota workaround. The current staging deployment remains unconfigured until the owner adds these values through Render and separately authorizes a deploy.

The proposed model is listed by Cloudflare as available on the Free plan, multilingual, and capable of function calling. Cloudflare documents zero data retention for standard stateless inference and says it does not use customer content to train models; model licensing remains governed by Z.ai, whose model repository lists MIT. Review the provider/model terms before sending personal data. ProofPath does not send private reviewer material or document contents to the model.

## Local Ollama development provider

`AI_PROVIDER=ollama` with `AI_MODEL` set to an already-installed model enables local inference without an API key. The tested preferred tag is `qwen3.5:4b`; `qwen3:4b` is the default fallback when the preferred tag is missing. The endpoint is fixed to `http://127.0.0.1:11434/api/chat`; `AI_BASE_URL` is ignored for Ollama so this mode cannot be pointed at a remote endpoint. The integration maps the application developer role to Ollama's system role, disables model reasoning output, supports bounded JSON-schema requests, streaming and token usage, and records provider usage as `ollama` with no external cost estimate. It does not enable dynamic catalogue tool calls or embeddings. The Copilot still retrieves only published catalogue context from PostgreSQL and attaches citations through the application.

This provider works only when the application process can reach Ollama on its own loopback interface. It is for local development, not a hosted deployment; the current Render staging environment reports AI unconfigured. Use `AI_MODEL` only for a model already installed; `npm run test:ai:ollama` never downloads models. Local invocation proves this machine's model path only, not external-provider behavior or RAG evaluation quality.

## Optional OpenAI adapter

The existing OpenAI Responses adapter remains available when `AI_PROVIDER=openai` with `AI_MODEL` (or `OPENAI_MODEL`) and a server-side `AI_API_KEY` (or `OPENAI_API_KEY`). `AI_BASE_URL` continues to configure the OpenAI-compatible base URL. The app does not require OpenAI credentials for Cloudflare. OpenAI token-cost estimates are only reported when configured; Cloudflare records neuron usage and does not claim an exact billed amount.

## PostgreSQL retrieval

Grounded Copilot retrieves from published university, academic programme, scholarship and opportunity records. The university, programme and scholarship searches use PostgreSQL `to_tsvector` / `websearch_to_tsquery` ranking and require a permitted official source reference. Results carry the source URL, title, checked date, freshness/verification state and retrieval timestamp/rank. Unpublished candidates and reviewer evidence are excluded. Scholarships include an explicit deadline state; a future or missing date is not described as an open cycle.

The schema has no `pgvector` extension or vector column. Full-text search is appropriate for the current catalogue size and avoids an unneeded extension, embedding backfill and database migration. Cloudflare embeddings are not enabled because this retrieval path does not use them.

## Authenticated MCP catalogue tools

The application JSON-RPC endpoint is `POST /api/mcp`. It requires the existing authenticated session and CSRF cookie/header pair, applies `MCP_REQUESTS_PER_MINUTE`, and exposes only read-only public catalogue tools. It supports current stateless MCP `2026-07-28` discovery and per-request version metadata/routing headers, plus the `2025-11-25` initialize handshake for older clients:

- `search_universities`
- `get_university_details`
- `search_programmes`
- `compare_programmes`
- `search_scholarships`

Tool results contain published records only, permitted official source references and retrieval metadata. Programme comparisons preserve the original tuition currency and period. The local `mcp:stdio` command shares the published-catalogue tools for development, supports both protocol eras and does not read research-preview files. The HTTP endpoint is the authenticated application integration.

Grounded Copilot retrieves through these same published-only tools before assembling its prompt. When the Cloudflare model requests a catalogue function, the server validates the tool name and arguments, executes only the existing allow-listed read-only handler, appends a compact result for the final answer, and attaches the returned source references. It limits tool output and tool-call rounds. It does not pass reviewer notes, private audit metadata, unverified candidate records or another student's workspace data.

## Local and staging verification

At the 2026-12-18 pre-release check, staging `/api/health/readiness` returned HTTP 200 with database connected, AI provider `none`, and `liveInvocation=false`. Local Ollama invocation is separately tested on the developer machine; it is not reachable from Render. To use hosted inference, the owner must configure a supported provider in Render and verify its account terms, quota, readiness and a synthetic published-data request. Do not paste provider tokens into chat or commit them to source control.

Migration `0036_cloudflare_ai_usage_and_free_quota.sql` is part of the previously applied staging migration history (ledger through 0069). The new release migrations are 0070–0075; see the [migration runbook](MIGRATION_RUNBOOK.md) before staging deployment.
