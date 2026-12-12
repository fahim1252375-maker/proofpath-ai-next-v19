# ProofPath AI — Ultimate research status

## Source archive integrity

The source-of-truth packet is `catalogue/research/global/final-execution-handoff-20261206/final-handoff.zip`. Its sidecar SHA-256 is `1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec`; the original embedded manifest lists 44 files. It was preserved unchanged. The reconstructed V21 ZIP is derivative, not authoritative.

## Existing private batch

Read-only SQL against Neon staging batch `bd9cb5ba-8885-4af1-b220-eb0feec37fe3` returned:

| Measure | Count / state |
| --- | ---: |
| Batch | 1, `review_required` |
| Source artifacts | 9 |
| Candidate identities | 71 |
| Universities | 30 |
| Academic programmes | 25 |
| Awards/scholarships | 16 |
| Lineage rows | 813, all `human_review_required` |
| Quality findings | 161 |
| Candidate rows not `review_required` | 0 |
| Lineage rows not `human_review_required` | 0 |

Public catalogue totals are 0 universities, 0 programmes and 0 scholarships. No decision, import, publication, restaging or source-archive change occurred in this pass.

## Work that still requires a human reviewer

- 52 unresolved findings (20 university, 19 programme, 13 award items).
- 2 quarantined NUS conflicts.
- Historical duplicate/relationship discrepancy 12 versus 4, including 12 unresolved historical mapping rows.
- 204 historical source references not reopened.
- Current official-source review of all candidate claims, including field-level source URL, publisher, access date, source hash and limitations.

Historical lineage is preserved but is not current verification. Search results are evidence leads, not approval. AI or import readiness cannot replace a genuine authenticated human decision. Candidates stay private until evidence is reviewed and publication controls are deliberately used by an authorized owner/reviewer.

## Next safe workflow

1. Reopen official sources and record source metadata and excerpts.
2. Resolve duplicate mappings and conflicts without moving evidence across entities.
3. Review each claim and field against the exact candidate and source reference.
4. Record an authenticated reviewer decision in the append-only ledger with rationale and source hash.
5. Preview transactional import and validate relationships.
6. Obtain owner publication approval, then use the existing publication workflow and audit trail.

See `V28_RESEARCH_INTEGRITY.md` for source-integrity context and current lineage controls.
