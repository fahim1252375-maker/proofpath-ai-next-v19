# Final Owner Action Register

> Historical V41–V45 action snapshot. See the [current owner action register](PROOFPATH_OWNER_ACTION_REGISTER.md) for PR #19, staging isolation, current RAG inputs and local verification blockers.

Date: 2026-12-14 (Asia/Dhaka)

1. **Calendar provider setup:** Create Google and/or Microsoft OAuth applications; configure redirect URIs matching `GOOGLE_CALENDAR_REDIRECT_URI` and `MICROSOFT_CALENDAR_REDIRECT_URI`; store client IDs/secrets and a random base64-encoded 32-byte `CALENDAR_TOKEN_ENCRYPTION_KEY` only in Render’s secret manager. Test consent and refresh in a provider sandbox.
2. **Staging database isolation:** Confirm the staging Render service points to a distinct staging Neon branch/database before authorizing any deploy that runs migrations. Read-only Render metadata did not expose enough information to prove isolation.
3. **RAG evaluation:** Restore the original Slice 6.2 CSV and Slice 6.20 golden/held-out plus Slice 6.23 development labels, including source manifests and hash provenance. Have an independent human review label quality before evaluation.
4. **Provider readiness:** Supply isolated sandbox configuration for payments, storage, email and malware scanning only through their respective secret managers/services; approve non-production checks separately.
5. **GitHub review:** Review [draft PR #18](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/18). Follow-up `d7f35b3d591f51a3ebb0299e36dac0e33041eda4` installs Chromium in CI; both `verify` runs and both Gitleaks checks passed. The prompt authorizes branch push and PR creation but prohibits merge and production deployment.
6. **Staging release:** After the database-isolation confirmation and PR review, provide explicit staging deployment approval. No staging or production change has occurred.


## Verification status

- **Implemented:** Local work is implemented and reported; owner-controlled actions remain.
- **Locally tested:** Local checks PASS as itemized in companion reports.
- **Authenticated browser tested:** Authenticated local browser QA PASS.
- **Provider sandbox tested:** Not tested.
- **Staging verified:** Not verified.
- **Production verified:** Not performed.
- **Blocked:** See this register for OAuth setup, RAG inputs, isolated staging confirmation, PR review and release approval.
