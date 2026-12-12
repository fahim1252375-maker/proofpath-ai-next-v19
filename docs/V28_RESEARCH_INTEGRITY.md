# ProofPath AI V28 research integrity report

**Scope:** read-only comparison of repository research artifacts and connected Neon staging counts. No candidate was reviewed, approved, rejected, imported or published in this work.

The archive at `catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip` matches its sidecar SHA-256 `1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec`. The embedded manifest contains 44 files and all listed byte counts/SHA-256 hashes pass the repository verifier. The read-only V28 normalized JSON and CSV are included in the V28 handoff ZIP under `artifacts/v28-release/research-preview/`.

## Staged batch verification

Read-only aggregate queries against existing batch `bd9cb5ba-8885-4af1-b220-eb0feec37fe3` returned:

| Check | Observed |
| --- | ---: |
| Batch | 1 |
| Source artifacts | 9 |
| Candidate records | 71 |
| University identities | 30 |
| Academic programme identities | 25 |
| Scholarship/award identities | 16 |
| Lineage rows | 813 |
| Quality findings | 161 |
| Candidate status `review_required` | 71 |
| Lineage status `human_review_required` | 813 |

The local normalized preview also reports 71/71 records `review_required`, `not_verified`, `import_ready=false` and `public_status=unpublished`. It wrote no database rows and performed no import or publication.

Public catalogue totals observed in the connected database were 0 universities, 0 programmes and 0 scholarships. The staged batch remains private. These are database counts from the inspection time, not claims of completed research verification.

## Known unresolved work

- The handoff queue contains 52 unresolved research items (20 university, 19 programme, 13 award).
- Two NUS conflicts remain quarantined; conflicting programme evidence is not treated as an approval. Parent institution mapping is kept separately from the contested programme row.
- The duplicate-resolution file contains 60 rows. Twelve are explicitly `unresolved_historical_reconciliation`; relationship counts in historical work differ (12 versus 4) and must not be silently reconciled by changing candidate IDs.
- 204 historical source references have not been reopened. Preserve those references as lineage, but do not assert they are current evidence.
- The older Slice 6.3 workbench is a different 12-candidate/8-identity scope; its 35 source/evidence entries are not interchangeable with the current batch’s nine source artifacts.
- The authoritative source ZIP is present at `catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip`; its SHA-256 sidecar matches `1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec`. Its internal 44-file manifest passed the repository verifier. The separate V21 reconstructed ZIP (SHA-256 `99fc9297914cce937d00d47b9b788a3636794e3bded895a042b2aab075f9b425`) is derivative and must not be substituted for the original archive.

## Integrity controls

The V24/V25 workflow keeps candidates `review_required`, records reviewer decisions in the append-only ledger, and separates review from import and publication. The V25 evidence-association regression has source and test coverage; no V28 change weakens candidate/entity scoping or publication gates. No unrelated evidence was attached, no SHA-256 manifest was rewritten, and no candidate data was edited.

## Owner actions

1. Decide the twelve historical relationship rows and four-versus-twelve mapping discrepancy with source-level evidence.
2. Resolve each quarantined NUS conflict using the correct official programme source.
3. Reopen stale sources and document access date, publisher, exact URL, claim, source hash and limitations.
4. Record genuine reviewer decisions individually; do not use this report as approval authority.
5. Approve import/publication separately after review and evidence gates pass.
