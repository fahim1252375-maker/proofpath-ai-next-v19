# V19 Temporary Public Demo

Observed: 2026-12-09, approximately 19:16 Asia/Dhaka.

## URL

<https://ventures-minimum-cancer-joint.trycloudflare.com>

## PASS

- Cloudflare Quick Tunnel established without a paid account or persistent resource.
- Origin is the isolated compiled Express app on loopback `127.0.0.1:3025`.
- Origin database is a fresh disposable PostgreSQL cluster on loopback port `55550`.
- Fresh migrations `0001`–`0035` were applied only to that disposable database.
- `GET /`, `/docs`, `/docs/ai`, `/docs/data`, `/docs/mcp`, `/docs/prompts`: HTTP 200.
- `GET /api/health`: HTTP 200, database connected.
- `GET /api/health/readiness`: HTTP 200, database ready; email and AI explicitly unconfigured.
- Main JavaScript asset fetched successfully through the public URL.
- Synthetic registration returned HTTP 201 and synthetic login returned HTTP 200; `/api/auth/me` returned the authenticated student session.
- HTTPS/security headers were observed through Cloudflare and Helmet.

## Limitations

- This is an account-less temporary Quick Tunnel, not a persistent Render deployment.
- The MacBook, local API, disposable PostgreSQL cluster and tunnel must remain running.
- Do not upload real student documents or use real personal data.
- OpenAI, Resend, OCR and catalogue publication are not active.
- The URL can change or stop when the process is interrupted.
