# ProofPath AI — AI Usage Report

**Scope:** source and local checks reviewed on 2026-12-18. This report distinguishes local inference from hosted configuration.

## Implemented technologies

- **Ollama (local development):** server-side adapter calls only `127.0.0.1:11434`. The preferred tested model is `qwen3.5:4b`; `qwen3:4b` is the configured fallback when the preferred model is unavailable. The application does not download models or expose Ollama over a public interface.
- **OpenAI Responses API (optional hosted adapter):** supported through server-side `AI_PROVIDER`, model and API-key configuration. No key is included in source, client bundles or this report.
- **Cloudflare Workers AI (optional hosted adapter):** supported through its server-side adapter and account credentials. Staging was not configured for it at the latest readiness check.
- **Anthropic and custom provider labels:** recognized by configuration/status code but invocation remains pending; they are not represented as working integrations.
- **Retrieval:** PostgreSQL full-text/lexical search over published catalogue records and attached source references. There is no deployed vector database or embedding retrieval system.
- **MCP:** five read-only catalogue tools are implemented: `search_universities`, `get_university_details`, `search_programmes`, `compare_programmes`, and `search_scholarships`. Local stdio and authenticated application transport are present; a public remote MCP deployment is not configured.

## Guardrails and cost controls

Requests pass through the authenticated ProofPath API. Retrieval excludes unpublished research candidates and private reviewer data. Student context is account-scoped and restricted to the permitted local-provider path; hosted providers do not receive private student profile context. Requests are rate-limited, time-bounded and retry-bounded. Local output length and retrieval context are bounded. Responses are validated before being returned; unsupported catalogue facts should be withheld or identified as unavailable. AI output is not a human review decision.

Conversation and usage data may be persisted by ProofPath according to the application schema. Provider zero-retention policies, where applicable, do not mean ProofPath conversation history is ephemeral.

## Actual local evaluation evidence

On the developer Mac, local `qwen3.5:4b` inference and the authenticated Student Copilot route were exercised against a disposable PostgreSQL database. A five-prompt synthetic grounding benchmark scored **13/17 checks (76%)** for qwen3.5:4b and **9/17 checks (53%)** for qwen3:4b. Recorded mean task latency in that run was approximately **13.9 s** and **16.9 s**, respectively. The benchmark is small and synthetic; neither score supports unattended factual or eligibility decisions. The raw responses were not retained. These results are local observations, not staging or production measurements.

The full server suite for this release passed 350 tests with 2 skipped across 93 passing and 1 skipped test files.

The authenticated browser path completed Student UI → ProofPath API → Ollama → validated/cited response → Student UI with local `qwen3.5:4b`. The normal grounded question cited its synthetic published source and rendered Helsinki. Four measured requests completed in 14.144–19.883 seconds at the API stream, while the response article appeared in 139–384 ms. The run confirmed no-evidence responses for Canada funding and affordability, withheld unsupported tuition and visa probability, excluded unpublished university and scholarship records, denied unauthenticated Copilot status (401) and Student administrator usage access (403), and persisted two synthetic `REQUEST_MORE_EVIDENCE` decisions with exact snapshot hashes without approving or publishing the test candidates. The fixtures remain only in a disposable database that is discarded after QA.

## Hosted runtime status

At the pre-release staging check, Render readiness returned HTTP 200 but reported provider `none`, AI unconfigured and live invocation disabled. Ollama on a developer computer is not accessible to Render. Hosted inference remains disabled until an owner configures and tests a supported provider in the staging secret manager. No credentials were read into this report.

## Limitations

- The public university, programme and scholarship APIs returned zero published rows at the pre-release staging check. Research candidate files are not public catalogue evidence.
- AI quality has only been measured with a small synthetic local benchmark and synthetic browser scenarios. No claim is made about real-world recommendation quality, admission eligibility, scholarship eligibility, visa outcomes or hosted latency.
- Human source review and catalogue publication remain separate protected workflows.
- Do not use model output as verified education, legal, visa, financial or admissions advice.
