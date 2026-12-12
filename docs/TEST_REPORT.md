# V30 Local Test Report

## Environment and limits

Tests use a disposable loopback-only PostgreSQL database named `proofpath_test`, synthetic student/admin accounts and a local application process. This report does not describe Neon, Render, staging or production.

## Results

| Check | Result |
|---|---|
| `npm ci` | Passed from the existing lockfile; no package/lockfile diff |
| `npm run build` | Passed: client typecheck, server typecheck, Vite production build and compiled server |
| Benchmark calculator unit tests | 1 file, 3 tests passed |
| `npm run test:server -- --reporter=dot` | 47 files and 208 tests passed against disposable loopback PostgreSQL |
| Disposable DB migrations | Fresh rehearsal applied all 37 migrations through `0037_commercial_crm_pilot_foundations.sql`; additional consecutive migration runs exited successfully with no pending migrations; ledger count remained 37 |
| `npm audit --omit=dev --audit-level=moderate` | Passed; zero production dependency vulnerabilities reported |
| Authenticated browser matrix | PASS: 287 checks, 0 route failures, all requested six viewport widths |
| Role boundary | Synthetic Student was denied Admin research review; API returned 403. Synthetic Student/Admin roles were confirmed by `/api/auth/me` and visible workspace role labels. |
| Browser Axe | 23 routes, 0 violations |
| Benchmark interactions | 10 initial cards; Agency filter returns 2; “tracking” narrows to 2; example scenario calculates 3.6 hours and BDT 1,800 from editable inputs |

Browser evidence: `artifacts/v30/browser-final-20261212-d/browser-audit.json` and its route screenshots. This is local synthetic evidence only; it does not verify staging/production, live providers, email, user outcomes, legal compliance or security against an external attacker.

## Performance note

Vite reports a 742.28 kB raw (187.43 kB gzip) Three.js chunk. Source dynamically imports Three.js from the Atlas illustration after viewport/idle checks, and application routes are lazy-loaded. The chunk-size advisory remains and deserves further performance measurement before production claims.
