# V23 research review staging

**State: implementation and isolated database rehearsal complete; shared Neon staging is pending the PR review, merge, deployment, and an authenticated owner-admin browser session.**

## Source provenance

The V23 source package SHA-256 is `c9f201292033904ce2cab151136f660bcd5ba3b2c3bae3c9eb09aa12ba2eb14f`. It restores the original handoff archive at `catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip`, SHA-256 `1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec`. The archive manifest lists 44 files; runtime checks verify every path, byte count, and SHA-256. The preview fingerprint and all nine source-artifact references are pinned and checked before a payload can be built.

The archived ZIP is the authoritative source for cumulative sources, field evidence, unresolved research, duplicate reconciliation, and the NUS conflict. A separate unresolved-queue CSV mirror differs from its archived copy. Both were preserved; the difference is surfaced for reviewers and does not alter staged evidence.

## Private queue behavior

`GET /api/admin/research-review/packet` requires an administrator session. `POST /api/admin/research-review/persist` requires an administrator session and CSRF token. A transaction advisory lock and stable idempotency key prevent duplicate batch creation under repeated or concurrent requests. Archive, preview, schema, and inventory failures stop before persistence.

The authorized payload contains:

| Private ingestion data | Rows |
| --- | ---: |
| Source artifacts | 9 |
| Candidate records | 71 |
| Lineage rows | 813 |
| Quality findings | 161 |

The candidate types are 30 universities, 25 programmes, and 16 scholarships/awards. Every candidate stays `review_required`, every lineage row stays `human_review_required`, and all nine source artifacts are `parsed`. The existing duplicate `source_id` lineage values are retained with deterministic `#2` suffixes to satisfy the schema uniqueness rule.

The endpoint writes only to ingestion review tables. It has no path to modify `universities`, `academic_programs`, or `scholarships`, and it does not approve, import, or publish records.

## Verification and live state

The isolated PostgreSQL 17.6 suite passed 37 test files / 163 tests, including authentication, role, CSRF, concurrency, idempotency, audit event, exact row counts, catalogue non-write, and transaction rollback checks. A fresh disposable database applied migrations 0001–0035 and a second migration run was a no-op. No migration file changed.

The connected Neon staging branch was inspected read-only: 35 migrations are present, catalogue and ingestion tables were empty, and no snapshot or scheduled snapshot was available. No Neon write was made. Render remains on V22 commit `c5cef293346036289e11f10d054f6883d4fcd51b`; no deploy or service configuration change was made.

## Research remains review-only

- 52 items remain unresolved.
- Four historical duplicate relationships remain pending a human decision.
- The NUS programme conflict remains quarantined.
- The original package contains zero fully verified and zero import-ready records.
- No candidate was staged to shared Neon, approved, or published during this execution.

After the V23 PR is reviewed, merged, and deployed, an authenticated administrator must open **V23 research review · 71 candidates**, select **Stage 71 candidates**, and verify the persisted 1 batch / 9 sources / 71 records / 813 lineage rows / 161 findings. The UI and database verification must confirm the states above before any later review or publication work.
