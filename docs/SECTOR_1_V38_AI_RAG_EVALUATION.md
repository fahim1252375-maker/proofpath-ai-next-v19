# V38 AI and RAG Evaluation Status

## Existing implementation preserved

V37 already contains provider routing, timeout/retry/fallback behavior, usage/quota controls, published-record retrieval and citations, explainable matching, request/usage records, and authenticated read-only MCP catalogue tools. V38 did not create duplicate AI routes or alter model selection. The current provider status endpoint remains a configuration report; no live AI call was approved or made.

MCP tools remain authenticated at `POST /api/mcp` and read only published catalogue records. No student document, private profile or internal institution note is available through these tools.

## Evaluation status

The current offline evaluator in `server/src/modules/data-lifecycle/retrieval.ts` reports lexical retrieval metrics and structural citation checks. It deliberately labels source URL reachability, snapshot-byte recomputation, semantic citation support, and claim groundedness as `NOT_RUN`. It separates answerable and no-answer cases and does not infer semantic correctness from lexical overlap.

There is no approved human-labelled query dataset in the worktree. Therefore:

- Human retrieval relevance: **pending**.
- Citation correctness against reviewed source snapshots: **pending**.
- Groundedness and unsupported-claim detection: **pending**.
- Regression score: **not reported**.
- Synthetic unit fixtures: software tests only, not benchmark evidence.

Before publishing an evaluation report, maintain a versioned dataset with query IDs, expected published record IDs, relevant source URLs/snapshot hashes, answerability labels, labeler identity, review date and adjudication notes. Keep synthetic and human-labelled datasets distinct. Run the evaluator against a pinned catalogue snapshot and record commit, migration head, dataset SHA-256, retrieval version, and report timestamp. Do not promote model or retrieval settings based only on synthetic examples.

## Provider readiness

Admin integration readiness at `GET /api/admin/integrations/readiness` reports provider/model configuration and explicitly says no provider request was made. V38 did not spend paid inference, test a live free allocation, or enable an external AI service. Provider credentials must remain in a secret manager. Owner approval is needed before any paid invocation or controlled external test.
