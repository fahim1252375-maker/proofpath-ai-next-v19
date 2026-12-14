# V34 AI, RAG, and MCP Checkpoint — 13 December 2026

## Verified local functionality

- Five focused test files passed: 29 tests covering OpenAI Responses adapter configuration and errors, mocked streaming student workflow, source citation metadata, AI usage logging, quota handling, authenticated catalogue MCP calls, read-only tool boundaries, and STDIO message handling.
- The authenticated MCP transport exposes `search_universities`, `get_university_details`, `search_programmes`, `compare_programmes`, and `search_scholarships`; tests verify that student/reviewer-private candidate data is not exposed.
- The grounded Copilot integration test uses a local mock provider and synthetic catalogue fixtures. It does not invoke an external AI provider.

## Retrieval evaluation result

`npm run rag:evaluate` completed in blocked status without database writes, imports, or publication. The original Slice 6.2 catalogue CSV and three versioned evaluation label files are missing:

- `catalogue/research/global/execution-slice-6.2-catalogue-governance-20261207/catalogue_research.csv`
- `catalogue/research/global/execution-slice-6.20-rag-evaluation-20261207/golden_queries.json`
- `catalogue/research/global/execution-slice-6.20-rag-evaluation-20261207/heldout_queries.json`
- `catalogue/research/global/execution-slice-6.23-evidence-calibration-20261207/development_calibration_queries.json`

The script produced a unique, preserved status artifact at `artifacts/rag-evaluations/run-2026-12-13T08-55-57-124Z/`. It reported 71 candidates in the preview but correctly did not treat those candidates as evaluation labels or calculate scores.

## Live boundary

The code exposes server-side provider configuration, but no live request was made. A verified provider key/model and owner-controlled runtime configuration are required for live readiness. External data publication and deployed RAG quality remain unverified. No secrets were read or changed in this audit.
