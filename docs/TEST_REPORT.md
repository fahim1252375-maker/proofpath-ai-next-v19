# V30 Local Test Report

## Environment and limits

Tests use a disposable loopback-only PostgreSQL database named `proofpath_test_v30`, synthetic student/admin accounts and a local application process. This report does not describe Neon, Render, staging or production.

## Results

| Check | Result |
|---|---|
| `npm ci` | Passed from the existing lockfile; no package/lockfile diff |
| `npm run build` | Passed: client typecheck, server typecheck, Vite production build and compiled server |
| `npm run test:server -- --reporter=dot` | 48 test files and 211 tests passed, including benchmark calculator coverage and 2 workspace integration tests |
| Disposable DB migrations | Fresh rehearsal applied all 39 migrations through `0039_workspace_student_data_consent.sql`; two consecutive reruns exited successfully with no pending migrations; ledger count remained 39 |
| `npm audit --omit=dev --audit-level=moderate` | Passed; zero production dependency vulnerabilities reported |
| Authenticated browser matrix | PASS: 295 route checks, 0 failed routes, all six viewport widths (360, 390, 768, 1024, 1280, 1440) |
| Role boundary | Synthetic Student was denied Admin research review; API returned 403. Student/Admin roles were confirmed by `/api/auth/me` and visible workspace role labels. |
| Browser Axe | 25 routes, 0 violations, 0 serious or critical findings |
| Workspace smoke | Synthetic owner created an unverified agency workspace successfully; UI route passed at all measured viewport widths |
| Evidence Passport smoke | Synthetic published-record fixture showed field evidence, source SHA-256, review/freshness state and conflict limitation; internal reviewer notes were absent |
| Benchmark interactions | 10 initial cards; Agency filter returns 2; “tracking” narrows to 2; example scenario calculates 3.6 hours and BDT 1,800 from editable inputs |

Browser evidence: `artifacts/v30/browser-final-20261212-j/browser-audit.json` and its route screenshots. Discovery data was disabled; its 503 fallback was observed and verified as an expected disabled state (61 requests), while all route checks passed. This is local synthetic evidence only; it does not verify staging/production, live providers, email, user outcomes, legal compliance or security against an external attacker.

## Performance note

Vite reports a 742.28 kB raw (187.43 kB gzip) Three.js chunk. Source dynamically imports Three.js from the Atlas illustration after viewport/idle checks, and application routes are lazy-loaded. The chunk-size advisory remains and deserves further performance measurement before production claims.
