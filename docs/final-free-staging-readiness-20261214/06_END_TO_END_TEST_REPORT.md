# End-to-End Test Report

- `npm run test:server`: 83 test files passed, 1 skipped; 303 tests passed, 2 skipped.
- `npm run build`: client/server TypeScript checks, Vite production build and server compilation passed. Vite still reports the existing 543.62 kB minified Three.js scene chunk advisory.
- Broad authenticated browser audit: 332 checks passed with no failures; Student-to-admin denial verified.
- Student shortlist/comparison: 6 checks passed, including one university/programme and university/programme/scholarship comparisons.
- Intelligence matching: 11 checks passed; fit remains distinct from eligibility; requirement evidence includes source, URL and SHA-256, with stale sources downgraded to unknown.
- Pathfinder task workflow: 6 checks passed, including private file metadata, prerequisite enforcement, history, VTODO export and reminder; no document bytes leaked.
- Agency 7, Institution 9, visa/pre-departure 7, Document Intelligence 5, calendar 6, Atlas performance 7, commercial roadmap 27 capabilities: passed. Exact output artifacts are under `artifacts/final-free-readiness-20261214/browser/`.
- RAG evaluation was executed and returned `BLOCKED_MISSING_RETRIEVAL_DATASET_OR_LABELS`; it was not treated as a pass.
- Payment, email, calendar provider and cloud-AI real sandbox calls were not made. Local mocks/provider probes are reported separately.
