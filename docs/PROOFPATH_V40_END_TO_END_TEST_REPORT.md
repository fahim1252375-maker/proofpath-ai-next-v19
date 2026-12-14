# ProofPath V40 End-to-End Test Report

## Automated checks

- `npm run build`: **PASS**. Includes client/server TypeScript checks, Vite production bundle, and server compilation.
- Full production build emitted one performance warning: lazy-loaded `OrbitalAtlasScene` is about 543.62 kB minified (134.75 kB gzip), above Vite's 500 kB warning threshold.
- `npm audit --audit-level=moderate`: **PASS**, zero vulnerabilities.
- `git diff --check`: **PASS** before the reports were added; rerun before commit.
- `npm run db:migrate` on disposable PostgreSQL: **PASS**, repeat run no-op.
- Full backend suite: **78 test files passed; 286 tests passed** against disposable local PostgreSQL after the V39 email regression test was incorporated.

## Browser workflows

Passing authenticated synthetic workflows, counts, viewport widths, and artifact directories are in `PROOFPATH_V40_AUTHENTICATED_QA_REPORT.md`. No real provider credentials, customer emails, production transactions, or production data were used.
