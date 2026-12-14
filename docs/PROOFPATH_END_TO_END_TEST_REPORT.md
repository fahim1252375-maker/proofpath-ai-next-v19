# End-to-End Test Report

Date: 2026-12-14 (Asia/Dhaka)

- `npm run build`: PASS (frontend typecheck, server typecheck, Vite production bundle, compiled server).
- `npm run test:server`: PASS, 80 files and 291 tests.
- Calendar provider/OAuth tests: 2 files and 5 tests PASS, included in the full suite. OAuth/token/calendar APIs were mocked; this is not provider sandbox evidence.
- Disposable migration replay: 67 migrations, second run no-op.
- Database backup/restore rehearsal: PASS to a new local disposable database; 67 migration entries and 3 calendar tables verified after restore.
- Full authenticated Chromium responsive audit: PASS, 295 checks / 0 route failures / 25 Axe routes / 0 serious or critical violations. Student/Admin route isolation verified. Evidence: `artifacts/v41-v45/browser-release-final2/browser-audit.json`.
- Calendar Settings browser smoke: PASS for Student age eligibility, disabled unconfigured providers, Administrator isolation, and both role-specific axe scans.
- Targeted PASS: Intelligence/matching (11), Pathfinder tasks (6), Agency CRM (7), Institution operations (9), visa/pre-departure (7), Document Intelligence (6), Atlas performance (6), and academic shortlist (6).
- Document Intelligence revocation browser flow confirmed a successful HTTP response, persisted empty derived fields and confidence, revoked state, and audit log entry. The browser test awaits the mutation before reading state.
- Atlas performance browser flow verified deferred scene loading, reduced-motion one-shot frame, visible animation and offscreen frame suspension.
- `npm audit --audit-level=moderate`: PASS, 0 vulnerabilities.

Production traffic, provider sandboxes, live email, payment transactions, Render staging, and shared Neon were not exercised.


## Verification status

- **Implemented:** Locally tested application workflows only; no external/live deployment.
- **Locally tested:** Build, 291 server tests, audit and local migration rehearsal PASS.
- **Authenticated browser tested:** Full route audit and focused authenticated browser workflows PASS.
- **Provider sandbox tested:** Mocked only; no provider sandbox.
- **Staging verified:** Not verified.
- **Production verified:** Not performed.
- **Blocked:** RAG inputs, provider sandboxes and isolated staging access are unavailable.
