# AI Provider Readiness

## Current source configuration

Provider status is resolved server-side by `server/src/modules/copilot/provider.ts`. The provider names include `none`, `openai`, `cloudflare`, `anthropic` and `custom`; only OpenAI and the constrained Cloudflare Workers AI adapter can currently invoke a model. An unimplemented provider stays in `adapter_pending` even if credentials exist.

OpenAI uses `AI_PROVIDER=openai`, `AI_API_KEY` (or the compatibility alias `OPENAI_API_KEY`) and `AI_MODEL` (or `OPENAI_MODEL`). Cloudflare uses `AI_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and the currently reviewed model `@cf/zai-org/glm-4.7-flash`, with daily quota safeguards. Do not put any of these secrets in Vite variables, docs, logs or screenshots.

## Live status

**Not verified in this local pass.** No live provider credential was read or used. Provider adapters, server-side status reporting, usage metadata and bounded request safeguards exist in source. Deployment configuration, provider terms, quotas, billing and grounded-answer quality require owner-controlled staging verification. No live AI readiness claim is made.

## Safe test path

Use mocked provider tests locally. For a future owner-approved staging check, configure the exact provider/model and secret in the hosting secret manager, verify readiness without exposing values, run one synthetic student prompt against published-only data, inspect citation/usage/error handling, and disable the provider if safety or quota behavior fails.
