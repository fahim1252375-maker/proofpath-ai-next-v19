# ProofPath AI V28 connected-service readiness

Read-only service inspection was performed for this V28 continuation. No Render, Neon, Resend or Framer settings were changed. No external email, AI request, catalogue import or deployment was initiated.

| Service | Observed | Status |
| --- | --- | --- |
| Render staging | `proofpath-atlas-staging-onma`, target branch `codex/v9-completion-20261208`, auto-deploy disabled; observed live SHA `d0aefcd4bf42c4327f32f4d9440c7cbf1c05a68e`. Read-only `/api/health/readiness` request timed out after 12 seconds. | **BLOCKED** for latest-source QA: observed deployment predates V26/V27, and current health could not be verified. No deployment or configuration was changed. |
| Neon staging | PostgreSQL 17 project; shared migration ledger through `0035_persistent_ingestion_staging.sql` | **BLOCKED** for this source’s complete migration state: `0036_cloudflare_ai_usage_and_free_quota.sql` and `0037_commercial_crm_pilot_foundations.sql` are pending. No migration run. |
| Existing research batch | 1/9/71/813/161 totals; every record and lineage row remains in its review-required state | **COMPLETED** as a read-only count check. No staging was repeated and no decisions/import/publication occurred. |
| Resend | Connected account returned no verified domains | **BLOCKED** for live transactional email. No message sent. The Render environment may contain a secret variable name; this is not proof that it is valid or deliverable. |
| AI providers | Source supports Cloudflare Workers AI and OpenAI; last inspected Render variable names did not include Cloudflare account/token or AI provider/model configuration | **PARTIALLY_COMPLETED** in source; live provider invocation **NOT_VERIFIED**. No provider request made. |
| University discovery | Tavily adapter and feature flag exist in source. Terms, plan and live quota were not verified. | **BLOCKED** for live search; no query made. |
| Framer | Connected account returned no ProofPath project | **NOT_STARTED** there; existing React/Vite site remains the product source. No duplicate site created. |

The local admin endpoint `/api/admin/integrations/readiness` introduced in V28 is a configuration-only view. A configured variable is not provider verification. Database migrations remain an owner-controlled staging action. Render starts with `npm run db:migrate:compiled && npm run start:compiled`, so a deployment could apply pending migrations. Do not deploy until the owner approves the exact SHA and database effects.

## Owner actions for staging

1. Review and separately authorize migrations `0036` and `0037` against a backup/restore plan and staging rehearsal.
2. Verify Cloudflare account plan, daily neuron usage, data terms and secret configuration in Render; separately approve deployment before a live request.
3. Verify an owned sending domain with Resend and its DNS records, then run only an owner-approved test to an address controlled by the owner.
4. Review Tavily terms, price/quota and privacy boundaries before enabling its feature flag.
5. Decide whether the connected Framer account should remain unused or receive a separate marketing brief.
