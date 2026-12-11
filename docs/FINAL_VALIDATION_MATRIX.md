# ProofPath AI V22 — Validation Matrix

| Check | Result | Evidence / scope |
| --- | --- | --- |
| Client typecheck | PASS | Included in the final `npm run build`. |
| Server typecheck | PASS | Included in the final `npm run build`. |
| Production build | PASS | Vite and server compilation succeeded. Vite still reports the 742.28 KB raw / 187.43 KB gzip deferred Three.js chunk. |
| Server tests | PASS | `npm run test:server`: 35 files, 155 tests, fresh disposable local PostgreSQL; includes funding text and current official applicant-country inclusion/exclusion filters. |
| Public filter regression | PASS | Funding substring, current-cycle official country inclusion, mismatch, and explicit exclusion behavior exercised with synthetic fixtures on disposable PostgreSQL. |
| Fresh migration rehearsal | PASS | Migrations 0001–0035 applied to a new local PostgreSQL database. |
| Migration replay | PASS | Re-running the migration command left the ledger at 35 entries. |
| Transaction rollback | PASS | The probe table and row disappeared after rollback; ledger remained at 35. |
| Browser routes and responsive widths | PASS | 68 routes; 206 checks at 390, 768 and 1440 px; zero route failures or horizontal overflow. |
| Browser interactions | PASS | Ten checks, including funding, applicant-country and deadline filter URL persistence; zero failures. |
| Accessibility | PASS | Axe WCAG 2.1 A/AA scans on seven representative public/auth routes at each of three widths; 21 scans, zero violations. |
| Browser runtime errors | PASS | Zero uncaught page errors, console errors or unexpected HTTP errors. Expected invalid-ID and unauthenticated admin responses were classified by the runner. |
| Dependency audit | PASS | `npm audit --audit-level=high`: zero vulnerabilities. |
| Git whitespace check | PASS | `git diff --check` passed before commits. |
| Local API health | PASS | `/api/health` returned `{"status":"ok","database":"connected"}` using the disposable database. |
| Live staging health/catalogue | PASS (read-only, prior V21 reconciliation) | HTTP 200 health and catalogue endpoints; catalogue arrays were empty. No V22 deployment followed. |
| Shared Neon migration/write | NOT RUN | No shared database operation was performed. |
| Owner/admin authenticated browser QA | NOT RUN | No owner credential/session was used. Synthetic student QA was local only; admin access was not bypassed. |
| Research target completion | BLOCKED | Existing candidates remain review-only; missing original archive and human decisions prevent truthful completion. |
| Live AI/OCR/email delivery | NOT RUN | No paid or external provider call was made. |
| Render deployment | NOT RUN | V22 is not live; deployment requires a separately authorized action. |

## Browser evidence

Latest successful report: `artifacts/v22/browser-2026-12-11T02-36-28-859Z/route-qa.json` (68 routes, 206 checks, 10 passing interactions, zero runtime or Axe issues).
Runner: `scripts/v22-browser-qa.mjs`

The runner signs up and signs in a synthetic student on the isolated local database. It does not bootstrap an administrator or contact external services.
