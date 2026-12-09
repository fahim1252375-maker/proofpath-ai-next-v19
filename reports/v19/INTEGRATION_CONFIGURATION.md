# V19 Integration Configuration

All values below are secret-manager entries, never Git files or chat messages.

| Variable | Scope | Required for |
|---|---|---|
| `DATABASE_URL` | server secret | Neon PostgreSQL |
| `PUBLIC_APP_URL` | server configuration | canonical HTTPS origin and links |
| `SESSION_SECRET` | server secret | session signing/secret boundary where configured |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | server secret/config | live Copilot/embeddings, only with zero-cost allowance |
| `RESEND_API_KEY`, `EMAIL_FROM` | server secret/config | verified test email delivery |
| `AI_PROVIDER`, `AI_BASE_URL` | server config | provider selection |
| `COOKIE_SECURE`, `TRUST_PROXY_HOPS`, `CORS_ORIGINS` | server config | HTTPS proxy and origin security |

Never place a secret in `VITE_*` variables. Keep live provider calls disabled until the owner confirms cost and sender/domain eligibility.
