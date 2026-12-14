# External Provider Report

- **AI:** local Ollama smoke passed; hosted OpenAI/other cloud provider readiness and real invocation are not verified. Render values are not exposed or changed.
- **Email:** local Mailpit synthetic message was captured. Resend or other live-provider test and domain verification were not performed; no real customer mail was sent.
- **Malware scanning:** ClamAV is unavailable in the local environment (`clamscan`/`clamdscan` absent and local scanner port closed). Existing fail-closed scanner queue remains; no substitute scanner was installed.
- **Private file storage:** development-only local filesystem behavior is tested. Production must use configured persistent object storage; the app's development filesystem flag is not a safe hosted storage substitute.
- **Payments:** mock checkout lifecycle and webhook validation are covered by application tests. No SSLCOMMERZ sandbox or live transaction was run.
- **Calendar:** mock synchronization and settings browser smoke passed. Google/Microsoft OAuth provider authorization was not performed.
- **Webhooks:** application validation tests exist; no external endpoint was invoked.
- Owner must configure and test provider sandbox credentials in the provider dashboards, keep secrets server-side, and set cost/quota limits. No credentials belong in chat or source control.
