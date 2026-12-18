# AI Provider Readiness

## Current source configuration

Provider status is resolved server-side by `server/src/modules/copilot/provider.ts`. The provider names include `none`, `openai`, `cloudflare`, `ollama`, `anthropic` and `custom`. OpenAI, the constrained Cloudflare Workers AI adapter, and local-only Ollama can invoke a model. Anthropic and custom remain `adapter_pending` even if credentials exist.

OpenAI uses `AI_PROVIDER=openai`, `AI_API_KEY` (or the compatibility alias `OPENAI_API_KEY`) and `AI_MODEL` (or `OPENAI_MODEL`). Cloudflare uses `AI_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and the currently reviewed model `@cf/zai-org/glm-4.7-flash`, with daily quota safeguards. Do not put any of these secrets in Vite variables, docs, logs or screenshots.

## Live status — checked 2026-12-18 before release deployment

Render staging service `proofpath-atlas-staging-onma` is configured for `codex/v9-completion-20261208`. Before the release PR, deployment `dep-dch8m9cs728c73c99cjg` was `live` at commit `6d1a26dc5d5d1927d014de9dd6d1c532a6508f27`. The live `/api/health/readiness` endpoint returned HTTP 200 and reported AI `unconfigured`, provider `none`, and `liveInvocation=false`. Render environment-variable key names contained no AI provider/model/key entries. No secret values were requested or read.

For an owner-approved OpenAI staging activation, set these in Render's service environment, keeping the key server-side:

- `AI_PROVIDER=openai`
- `AI_API_KEY=<owner-configured secret>` or `OPENAI_API_KEY=<owner-configured secret>`
- `AI_MODEL=<owner-selected supported model>` or `OPENAI_MODEL=<owner-selected supported model>`

No separate `AI_ENABLED` flag is read by this adapter; a valid provider, key and model make `liveInvocation` true. Optional embeddings use `AI_EMBEDDING_MODEL` or `OPENAI_EMBEDDING_MODEL`. Optional safeguards/configuration include `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`, `AI_MAX_RETRIES`, and `COPILOT_REQUESTS_PER_MINUTE`. Do not copy placeholder values from this document into production. After an owner configures staging, verify readiness and a synthetic, published-data-only request before relying on the provider.

When no provider is configured, guided responses remain the fallback and are constrained to published workspace records. Provider adapters, server-side status reporting, usage metadata, retries, timeouts, rate limits, and provider-error handling are implemented in source. Local invocation has now been tested on this machine; hosted provider invocation, deployment billing/quota behavior, and answer quality on real student questions remain unverified until an owner-configured hosted provider is tested.

## Local Ollama implementation — checked 2026-12-18

The existing Ollama adapter is enabled only when `AI_PROVIDER=ollama` and `AI_MODEL` names an installed local model. The tested preferred tag is `qwen3.5:4b`; `qwen3:4b` is the default fallback when the preferred model is missing. All requests and runtime readiness checks use `127.0.0.1:11434`; no remote tunnel or public Ollama listener is used. `/api/copilot/status` and readiness distinguish an installed, reachable local model from a configured-but-unavailable one. Request rate limiting remains in force.

This worktree's local Ollama was exercised through the authenticated Student Copilot route using `qwen3.5:4b` and a disposable PostgreSQL 17 database replayed through migrations 0001–0069. The integration covered registration/session authentication, CSRF, student role boundaries, live model invocation, source citation, token usage logging, local model-unavailable fallback, and an adversarial prompt. A synthetic published university fixture was created only inside that disposable database and removed with the container.

The same five synthetic source-grounding prompts were benchmarked through ProofPath's Ollama adapter for `qwen3:4b` and `qwen3.5:4b`. The run scored 9/17 checks (53%) and 13/17 (76%), respectively. Mean recorded task latency was about 16.9 seconds for qwen3:4b and 13.9 seconds for qwen3.5:4b. qwen3.5:4b is the better of these two tested local models, but its score and adversarial misses do not support unattended factual advice. Both models used local GPU inference; observed loaded memory was about 3.2 GB and 4.1 GB. Evaluation data and hashes are in `artifacts/phase2-catalogue-data-20261216/ollama-benchmark/`; raw answers were not retained.

Before saving a streamed Copilot response, the server now checks high-risk numeric claims against evidence associated with the same retrieved catalogue record and field. It does not use source retrieval dates as deadline evidence. When a local model is unavailable, the server returns a deterministic cited fallback. If no published records with official sources match, the server abstains without calling the model. The response is buffered until validation completes, so SSE remains the transport but text is delivered as a checked response event rather than incremental unreviewed model tokens.

This verifies local development integration only. It does not configure Render, establish hosted zero-cost inference, publish catalogue records, or validate answer quality across real student questions. Local usage is not a substitute for current official source research and human review.

## Hosted free-tier option recheck — checked 2026-12-16

Cloudflare Workers AI remains the only already-supported hosted option in this repository that has a documented free allocation suitable for a staging trial. Cloudflare's current pricing page lists 10,000 Neurons per day at no charge on Workers Free; usage beyond that requires a Paid plan, and Paid usage above the included allocation is billed. The existing adapter is pinned to `@cf/zai-org/glm-4.7-flash`; Cloudflare's current model/changelog documentation lists it among models that remain available on Workers Free, while other newer models are explicitly paid-plan restricted. The application has an atomic per-database UTC-day reservation cap of 10,000 neurons, a reviewed estimate for this model, and fails closed for unreviewed model IDs. This local cap cannot see other workloads sharing the Cloudflare account quota; a no-cost staging trial therefore requires the owner to keep the Cloudflare account on Workers Free and not enable paid credits or overage billing.

Cloudflare currently describes GLM-4.7-Flash as zero-data-retention for standard inference. Its data-usage documentation says prompts and outputs are processed only as needed, not used to train models, but operational metadata may be retained. ProofPath itself stores conversation messages and usage in its own database according to the application schema, so provider zero retention does not mean ProofPath conversation history is ephemeral. Review the current [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/), [GLM-4.7-Flash model page](https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/), [Workers AI data-usage terms](https://developers.cloudflare.com/workers-ai/platform/data-usage/), and [model access changelog](https://developers.cloudflare.com/changelog/product/workers-ai/) before activation; pricing and availability can change.

Hosted inference is still **not configured or live** on Render. To evaluate it without sharing a secret in chat, the owner would create/use a Cloudflare account on Workers Free, create a server-side token with the required Workers AI run permission, then configure Render staging only with `AI_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `AI_MODEL=@cf/zai-org/glm-4.7-flash`. Do not add a payment method, enable Workers Paid, or purchase AI Gateway credits for this no-cost test. No production configuration change is authorized by this local milestone.

## Safe test path

Use mocked provider tests locally. For a future owner-approved staging check, configure the exact provider/model and secret in the hosting secret manager, verify readiness without exposing values, run one synthetic student prompt against published-only data, inspect citation/usage/error handling, and disable the provider if safety or quota behavior fails.
