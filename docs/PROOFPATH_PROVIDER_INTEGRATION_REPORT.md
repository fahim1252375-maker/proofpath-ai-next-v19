# ProofPath AI Provider Integration Report

Date: 2026-12-14 (Asia/Dhaka)
Branch: `codex/proofpath-final-zero-cost-readiness`
Base SHA: `0ddf314c7517405bee430b55fd8f6193c30a7f3c`
Implementation SHA: `7e92f2ad3aae084a276f482ad50719ff81b67070`
PR #19: Draft, checks passed on this SHA.

| Provider/integration | Verification level | Result and limit |
|---|---|---|
| Ollama | Real local service | Authenticated local Copilot integration 1/1 passed with an already-installed model. No download or paid API request. This does not verify hosted AI. |
| OpenAI / Cloudflare AI | Unit and mock adapter tests | Server-side adapter behavior is tested. No cloud credentials or live API request. |
| ClamAV | Real local Docker scanner | Direct clean/EICAR smoke passed; queue workflow 4/4 passed; disabled scanner stays `not_configured`. No hosted scanner configured. |
| Tesseract/Poppler | Local binary/container evidence inherited from merged V41–V45 | English OCR smoke passed on synthetic content; OCR is not document authenticity verification. Bangla OCR coverage was not confirmed. |
| Email / Mailpit | Prior local synthetic SMTP rehearsal | Synthetic message was visible in local Mailpit; no external email was sent. Resend/Brevo credentials/domain are not configured or live-verified. |
| Google/Microsoft Calendar | Mock OAuth/provider tests | PKCE, state, encryption and adapter lifecycle are implemented/tested with mocks. No app registration, real OAuth, or calendar sync was exercised. |
| Payment / SSLCOMMERZ | Unit/mock only | No sandbox merchant credentials, charge, or live transaction. Blocked — merchant sandbox credentials required. |
| S3-compatible storage | Signing/ownership mocks | Signed intent and account ownership tests pass; no real local S3 service or external bucket was used. Keep object storage disabled until separately verified. |
| RAG | No score | Blocked on the original source catalogue and human-labeled query files; no metrics asserted. |

Local scans and tests are not live-provider evidence. Secrets remain owner-managed and must not be pasted into chat. See [provider architecture](LIVE_AI_ARCHITECTURE.md) and [owner actions](PROOFPATH_OWNER_ACTION_REGISTER.md).
