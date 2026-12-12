# Free-first AI provider evaluation

**Checked 12 December 2026.** This is documentation research, not account verification or a live provider invocation.

## Recommendation

Keep the provider-neutral adapter and select Cloudflare Workers AI as the first candidate for an owner-approved staging trial, using `@cf/zai-org/glm-4.7-flash`. The current Cloudflare documentation lists the model and describes it as available on both Workers Free and Paid plans; the free allocation is 10,000 Neurons per account per day and requests fail when the allowance is exhausted. The application implementation reserves against a conservative local daily allowance and has no paid fallback.

This is a **conditional engineering recommendation**, not proof that this account has free access, no card requirement, a supported deployment path from the current Render region, or remaining account quota. The owner must verify those facts in the Cloudflare account before configuring a deployment. Do not add a paid Workers plan, AI Gateway credits, or billing method for this project.

## Comparison

| Requirement | Cloudflare Workers AI + GLM-4.7-Flash | Gemini Developer API Free tier |
| --- | --- | --- |
| Model and API | Official model page lists the model, OpenAI-compatible chat completions, function calling and streaming. | Gemini API offers a free tier for selected models and regions. |
| Free use | Workers AI includes 10,000 Neurons/day on Workers Free; overage requires a paid plan. Current model catalog/changelog lists GLM-4.7-Flash among Free-plan models. | Free input/output tokens for selected models with rate limits. Paid access requires linking billing and either a minimum $5 prepayment or a billing account, depending on account eligibility. |
| Hard stop behavior | Project adapter reports quota exhaustion and has no automatic paid fallback. Cloudflare documents requests fail after applicable free limits. | Free tier is separate from paid tier; paid billing requires an explicit upgrade, but account behavior and model availability must be rechecked at configuration time. |
| Bangladesh | Global service availability is not a substitute for checking the owner’s account, Render egress, terms and data path. No account-level verification was done. | Bangladesh appears in Google’s current supported-region list. |
| Content use / retention | Cloudflare states standard Workers AI inference has zero data retention after request processing and that Customer Content is not used to train AI models, subject to stated exceptions and feature-specific storage choices. | Google’s free tier explicitly says content may be used to improve Google products; paid tier says content is not used for that purpose. |
| Student age / use | Must still be reviewed against Cloudflare and model provider terms before serving minors. No legal conclusion is made here. | Additional Terms say the API user must be 18+ and API Clients must not be directed to or likely accessed by under-18 users. ProofPath has under-18/unknown account age bands, so the free Gemini API is not a suitable default for this student-facing service. |
| Commercial use / model license | Cloudflare service terms govern the hosted API. The upstream Z.ai GLM-4.7-Flash model card identifies the weights as MIT licensed; hosted-service terms and model license are separate. Owner/legal review remains required. | Google describes the free tier as for developers/small projects, but the content-use and age terms conflict with ProofPath’s privacy and student audience constraints. |
| Account/card condition | Published pricing documents the Workers Free plan and free AI allocation but does not make an account-specific no-card promise. Verify the actual owner account; do not add a card to test. | The free-tier documentation does not say billing is required to begin, but free account/project verification may apply. Paid upgrade requires a payment method and a minimum prepayment in relevant cases. |

## Current implementation boundary

- Server-only Cloudflare adapter for `@cf/zai-org/glm-4.7-flash`, OpenAI-compatible chat completions, structured responses, function calls, streaming, timeout/retry handling and safe errors: implemented in source.
- Daily neuron reservation, settlement and quota-exhaustion handling: implemented and locally tested against disposable PostgreSQL.
- OpenAI adapter remains optional; no provider is required by the app.
- The Copilot can retrieve catalogue data using PostgreSQL full-text search and attach source references. Retrieval is lexical, not vector or graph RAG.
- No provider secret was read or changed for this evaluation. No real AI request was issued. Live AI is not verified.
- Sensitive documents are not automatically attached to Copilot context. Do not use AI for under-18 users until provider terms, consent, age treatment and legal review are resolved.

## Owner checks before a staging invocation

1. In Cloudflare, verify the project is on Workers Free, the selected model remains available there, daily account headroom is adequate, no paid billing method or plan is required, and the owner accepts the Cloudflare service/model terms.
2. Confirm Render’s outbound route and Cloudflare access work from the actual staging region without routing or account changes that incur paid charges.
3. Confirm the privacy notice, age gating and data-processing disclosures before any real student content is sent.
4. Only then enter server-side secrets in the deployment secret manager and run a synthetic, non-sensitive end-to-end invocation. If any free-only condition is not met, keep live AI disabled.

## Official sources

- [Cloudflare Workers AI pricing and daily free allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [Cloudflare GLM-4.7-Flash model page, API features and streaming](https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/)
- [Cloudflare Workers AI data use, retention and model-license boundary](https://developers.cloudflare.com/workers-ai/platform/data-usage/)
- [Cloudflare Workers AI rate limits](https://developers.cloudflare.com/workers-ai/platform/limits/)
- [Cloudflare changelog: models available on Workers Free](https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/)
- [Z.ai GLM-4.7-Flash model card and license metadata](https://huggingface.co/zai-org/GLM-4.7-Flash)
- [Gemini API pricing and data-use tiers](https://ai.google.dev/gemini-api/docs/pricing)
- [Gemini API available regions](https://ai.google.dev/gemini-api/docs/available-regions)
- [Gemini API billing and paid-tier requirements](https://ai.google.dev/gemini-api/docs/billing)
- [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms)
