# V34 Catalogue Governance Checkpoint — 13 December 2026

## Implemented locally

- Corrected duplicate-conflict scoping in catalogue lifecycle gate evaluation.
- Previously, the current record's own ID and label were inserted into the values being checked against the current record; with any entries in the historical duplicate matrix, that made unrelated candidates appear to have unresolved duplicates. The gate now compares only the issue's `canonical_entity_id` and `candidate_id` with the exact current ID or label.
- Existing source-hash checks, named reviewer-decision requirements, human approval and publication gates, adjacent lifecycle transitions, idempotency keys, transactions, and audit records are unchanged.

## Verification and limits

- `catalogue-gates.test.ts`, `catalogue-governance.test.ts`, and `catalogue-review-policy.test.ts`: 13 tests passed.
- Server TypeScript check passed.
- No migration or catalogue row was changed. No reviewer decision was recorded, no import or publication ran, and no shared database or hosted service was accessed.
- This removes an unrelated-record blocker; it does not resolve any actual NUS or other duplicate, verify candidate evidence, or authorize publication. Those remain human and source-evidence tasks.
