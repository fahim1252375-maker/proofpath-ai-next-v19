# Research and RAG Report

> Historical evaluation snapshot. The latest run remains blocked with null scores because the original Slice 6.2, 6.20 and 6.23 inputs are absent. See [current RAG evaluation](PROOFPATH_RAG_EVALUATION_REPORT.md) and the header-only human review template.

Date: 2026-12-14 (Asia/Dhaka)

`npm run rag:evaluate` completed with `BLOCKED_MISSING_RETRIEVAL_DATASET_OR_LABELS`. It returned `scores: null`, `database_written: false`, `import_performed: false`, and `publication_performed: false`.

Missing source inputs:

- Slice 6.2: `catalogue/research/global/execution-slice-6.2-catalogue-governance-20261207/catalogue_research.csv`
- Slice 6.20: `golden_queries.json` and `heldout_queries.json`
- Slice 6.23: `development_calibration_queries.json`

The existing 71-candidate preview remains review-only and is not substituted for relevance labels. No universities, programmes, scholarships, sources, judgments or RAG scores were fabricated. The generated blocked status is stored under the unique `artifacts/rag-evaluations/run-*/` directory.


## Verification status

- **Implemented:** RAG evaluator is present; evaluation did not run because required original labels/data are absent.
- **Locally tested:** Evaluator safely returned blocked status, null scores and zero writes/import/publication.
- **Authenticated browser tested:** No catalogue candidate review or publication was attempted in browser QA.
- **Provider sandbox tested:** Not applicable.
- **Staging verified:** Not verified.
- **Production verified:** Not performed.
- **Blocked:** Restore original Slice 6.2, 6.20 and 6.23 source/evaluation files and have labels reviewed.
