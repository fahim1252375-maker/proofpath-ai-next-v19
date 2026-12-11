# ProofPath AI V23 — Research review staging

**Status:** implementation prepared in the V23 source package; not yet deployed. The V22 upload-ready source archive used as the working base has SHA-256 `88fb672c1c42c793ddc40f3b2979b73311cb1996d775de20099a5def0da4cc67` and archive comment `2707ff99d762320baa1281871928fea5b564c4ed`.

## Why this change exists

The V19 research review page displayed 71 candidates from an offline packet, while the live catalogue tables were empty. The review page was explicitly read-only, so the candidates could be inspected and exported but could not be staged into the persistent database review queue.

The original handoff archive was recovered from the conversation upload and restored at:

`catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip`

SHA-256:

`1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec`

The archive manifest contains 44 file entries; all 44 SHA-256 checks passed during V23 preparation. The preview's recorded archive hash and supplied archive hash both match the recovered ZIP.

## V23 implementation

- Added runtime verification of the recovered source ZIP against both hashes recorded in the research preview.
- Added an administrator-only, CSRF-protected endpoint: `POST /api/admin/research-review/persist`.
- The endpoint builds and validates the payload from the preserved offline packet and uses the existing idempotent ingestion persistence layer.
- Added a PostgreSQL transaction advisory lock around the idempotency check to make repeated/double submissions safe.
- Added a `Stage 71 candidates` action and database persistence status to the administrator research review page.
- Updated the admin navigation label to V23.

The staging action writes only to the private ingestion tables:

| Table | Expected rows |
|---|---:|
| `ingestion_batches` | 1 |
| `ingestion_source_artifacts` | 9 |
| `ingestion_records` | 71 |
| `ingestion_lineage` | 813 |
| `ingestion_quality_findings` | 161 |

All candidate records are stored as `review_required`; lineage remains `human_review_required`. Three repeated historical `source_id` lineage fields are retained as `source_id#2` so the existing database uniqueness key can store both values without dropping evidence. The action does **not** write to `universities`, `academic_programs`, or `scholarships`, and does not verify, approve, import into the public catalogue, or publish any record.

## Preserved research state

- 30 university candidates
- 25 programme candidates
- 16 scholarship/award candidates
- 52 unresolved research items
- 4 historical duplicate relationships requiring explicit decisions
- NUS programme conflict remains quarantined
- 161 quality findings
- 813 lineage rows
- 0 fully verified records and 0 import-ready records in the original handoff

The data must not be bulk-published. Historical source records require reopening and current verification, and the unresolved/duplicate/NUS issues require explicit human decisions.

## Live environment findings on 2026-12-11

- V22 is live on Render at deployment `dep-dcdmk167bikc73es9d7g`, commit `c5cef293346036289e11f10d054f6883d4fcd51b`.
- Render service plan is Free and automatic deploy is disabled.
- The Neon staging database contains 35 applied migrations and one verified admin account.
- Before V23 staging, the catalogue tables and ingestion tables were empty. No database writes were made during V23 preparation.
- The university-list SQL query was measured with `EXPLAIN ANALYZE` at approximately 0.048 ms on the staging database. The observed 30-second first-request timeout is therefore unlikely to be caused by the SQL query itself; a Render Free cold start or connection wake-up is the leading hypothesis. This is not yet confirmed from a matching request trace.

## Deployment and activation

After the V23 source is deployed, an authenticated administrator opens **V23 research review · 71 candidates** and selects **Stage 71 candidates**. The action is idempotent; repeating it for the same source ZIP does not create duplicate batches.

After staging, the public catalogue is still expected to show no programmes until a separate review process has refreshed sources, resolved blockers, and explicitly approved eligible records. That empty public catalogue is a governance safeguard, not a missing demo-data issue.

## Verification limitation

The V23 source package was edited locally. A dependency installation attempt (`npm ci --include=dev`) did not complete because package retrieval timed out in the execution environment. Therefore the new TypeScript build and automated test suite have **not** been run. Do not describe this V23 package as production-ready until CI/build/tests and authenticated browser QA pass.
