# External Dependency Matrix

| Capability | Local source foundation | External requirement | V30 status |
|---|---|---|---|
| PostgreSQL catalogue/RAG | SQL schema and retrieval modules | Environment-specific database and approved published records | Local disposable DB only; no shared DB access |
| OpenAI/Cloudflare AI | Server-side adapters and usage safeguards | Owner-managed secret, model/terms/quota review, live grounded QA | Not verified |
| University search | Feature-gated source adapter | Provider account/key, current plan/terms, quota decision | Not enabled or tested live |
| Email delivery | Server provider abstraction | Verified sender/domain, provider configuration and consent-compliant templates | No message sent |
| Agency/institution collaboration | Local workspace/consent routes, UI and migrations | Owner verification flow, adult age-assurance policy, terms/retention review, independent tenant security review, operational support | Local foundation implemented; not deployed and not ready for real student data; reference V30 migration schema differs and must be reconciled before combining branches |
| Payments | Plan/subscription records | Merchant account, signed webhook secret, legal/finance decision and sandbox/live QA | Disabled |
| University direct application | External-channel tracking concepts | Institution contract/API authorization | Not implemented |
| Staging/production | Render deployment config in repo | Owner approval for deployment and migration, rollback plan | Not performed |
| Verified education records | Research governance and candidate evidence modules | Human evidence review and explicit publication action | Existing candidate packet remains review-gated |
