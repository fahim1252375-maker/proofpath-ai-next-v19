# ProofPath AI RAG Evaluation Report

Date: 2026-12-14 (Asia/Dhaka)
Branch: `codex/proofpath-final-zero-cost-readiness`
Base SHA: `0ddf314c7517405bee430b55fd8f6193c30a7f3c`
Implementation SHA: `7e92f2ad3aae084a276f482ad50719ff81b67070`
PR #19: Draft, checks passed on this SHA.

## Exact result

`npm run rag:evaluate` completed with status `BLOCKED_MISSING_RETRIEVAL_DATASET_OR_LABELS`. It counted 71 preview candidates for context only and returned `scores: null`, `database_written: false`, `import_performed: false`, and `publication_performed: false`. Candidate records were not used as evaluation labels.

The run artifact is `artifacts/rag-evaluations/run-2026-12-14T08-10-22-184Z/evaluation_status.json`; candidate-preview SHA-256 recorded there is `55bb3d0621ef09cc078c5a3d9dc20598c7fd43dbadaf7d77dc94a427594a2f64`.

Missing original files:

- `catalogue/research/global/execution-slice-6.2-catalogue-governance-20261207/catalogue_research.csv`
- `catalogue/research/global/execution-slice-6.20-rag-evaluation-20261207/golden_queries.json`
- `catalogue/research/global/execution-slice-6.20-rag-evaluation-20261207/heldout_queries.json`
- `catalogue/research/global/execution-slice-6.23-evidence-calibration-20261207/development_calibration_queries.json`

The evaluator already contains baseline/improved lexical retrieval methodology for answerable and no-answer labels when originals are present. This branch adds a blank human-review CSV and instructions for human faithfulness, answer relevancy, retrieval correctness and citation correctness review. No labels or metric scores were fabricated. See [dataset guide](RAG_HUMAN_EVALUATION_DATASET_GUIDE.md).
