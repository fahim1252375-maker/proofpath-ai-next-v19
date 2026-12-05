# Phase 2F source verification and baseline

This report records the source comparison and baseline checks completed before Phase 2F implementation changes.

## Canonical source and archives

- Primary source: `proofpath-ai-phase2e-release-candidate.zip` and its extracted `proofpath-ai-next/` project. The in-workspace project matched the archive source, apart from local `.env`, dependencies and build output.
- Comparison source: `proofpath-ai-next-phase2.zip` (the supplied Phase 2D archive).
- Additional supplied source: `proofpath-ai-next-cv-qa-latest.zip`, which also has migrations `0001`–`0019`; it contains no separate currency module or research-lead CSV files.
- No source-only project files were found in the Phase 2D archive that are absent in Phase 2E. Phase 2E adds the post-Phase-2D functionality and deployment materials.

## Reconciled discrepancies

### Migrations and database

- Phase 2D contains migrations `0001`–`0010`.
- Phase 2E contains migrations `0001`–`0019`; it adds Pathfinder, catalogue import/review, revisions and CV Studio features through additive migrations `0011`–`0019`.
- Migrations `0020`–`0022` are not present in either supplied project ZIP. They cannot be treated as missing applied schema from the supplied source history.
- The configured database reports PostgreSQL **17.6** and all Phase 2E migrations `0001`–`0019` as applied.
- The application schema includes the tables and columns added by the shipped migrations. The pre-change build and integration suite pass against the configured database.

### Currency

Neither Phase 2D nor Phase 2E contains a currency conversion module, exchange-rate endpoint, BDT conversion logic or related cache. Currency fields exist only on budgets, tuition and scholarship awards. The earlier currency-module finding is not a regression in the supplied Phase 2D-to-2E source lineage; it appears to refer to another source version or assessment. No BDT date behavior can be validated from these archives.

### Test inventory

- Phase 2D contains 15 integration test cases.
- Phase 2E contains 20 integration test cases. All 15 Phase 2D case names are still present; five new cases cover catalogue imports, requirements review, catalogue revisions, CV Studio/PDF and Pathfinder.
- The claim of 24 passing tests and one failure is not reproduced by either supplied archive.
- Baseline Phase 2E integration suite passes all 20 tests. The comparison shows no test case was removed between the supplied Phase 2D and Phase 2E archives.

### Runtime compatibility

- `package.json` declares no `engines` field. The locked Playwright package is 1.65.2 and declares Node.js `>=20`.
- The CI workflow explicitly uses Node.js 22. The production Dockerfile pins Playwright image tag `v1.65.2-noble`; its Node runtime was not yet inspected in a completed container because the Phase 2E image build did not finish.
- The local verification host runs Node.js 24.22.3. The project’s configured and tested support target is Node.js 22, consistent with CI and the Playwright minimum.
- The project’s Compose and CI configurations target PostgreSQL 17.6; the configured local database is PostgreSQL 17.6.

### Catalogue datasets

Neither supplied Phase 2D/Phase 2E archive contains CSV files or `catalogue/research/phase2-tranche-001/`. No 25-lead dataset can be recovered from these project archives. A read-only aggregate query on the configured database found 0 universities, 0 academic programs, 0 scholarships and 0 opportunities (0 published in each type), plus 0 research items and 0 normalized duplicate research URL records. No catalogue records were imported or published during the check.

## Pre-change baseline

| Command/check | Result | What it establishes |
| --- | --- | --- |
| `npm run build` | **PASSED** | Frontend typecheck, backend typecheck and Vite production build. Existing OrbitalAtlas chunk-size warning remains. |
| `npm run test:server -- --reporter=dot` | **PASSED**, 20 tests | Existing API integration behavior against the configured PostgreSQL database, including CV PDF generation. |
| Migration inventory and PostgreSQL version query | **PASSED** | PostgreSQL 17.6; all 19 Phase 2E migrations applied. |
| Read-only catalogue inventory and URL duplicate preflight | **PASSED** | No catalogue records or existing research rows; the migration can add normalized URL uniqueness without affecting existing records. |
| Phase 2D/2E test-name comparison | **PASSED** | All 15 earlier test cases remain in Phase 2E; the later archive adds five. |
| Archive CSV/currency/migration search | **PASSED** | No Phase 2D or Phase 2E currency module, CSV leads, or migrations `0020`–`0022` are present. |

No Phase 2F source code or migration has been changed at the time this baseline was recorded.
