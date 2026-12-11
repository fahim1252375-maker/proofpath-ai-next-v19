# ProofPath AI V22 — Research Report

## Retained evidence inventory

The source-of-truth remains the surviving research handoff, source/evidence CSVs, Slice 6.3 workbench and Slice 6.19 run manifest described in [V21 source reconciliation](V21_SOURCE_RECONCILIATION.md). The inventory is:

| Entity | Retained candidates | V22 target | Gap |
| --- | ---: | ---: | ---: |
| Universities | 30 | 120 | 90 |
| Bachelor's programmes | 25 | 150 | 125 |
| Scholarships / awards | 16 | 120 | 104 |
| **Total** | **71** | **390** | **319** |

The 71 candidates remain review-only. The evidence set contains 52 unresolved research items and 161 quality findings. Four historical duplicate relationships still need individual human decisions. The NUS conflict remains quarantined. No V22 record was automatically verified, approved, imported or published.

## Source and lineage gaps

- The original 44-file research handoff ZIP and its separate checksum are missing. The surviving reconstructed bundle is derivative and is not byte-equivalent proof of the original.
- The historical Slice 6.3 workbench and Slice 6.19 manifest are preserved. The manifest references unavailable inputs and does not recover them.
- Retrieval evaluation remains blocked by missing source CSV and labeled development, golden and held-out query sets.
- V22 added no unverified academic facts and did not claim that the 120/150/120 targets were met. The V21 offline ingestion report remains the last completed review-only ingestion run; its artifacts are preserved.

## Publication boundary

The public university, programme and scholarship endpoints returned empty arrays in the read-only staging check. This is consistent with the absence of approved published records. Research candidates must receive current official-source evidence, hashes, field-level review, explicit duplicate decisions and human approval before any authorized import or publication. No shared Neon write was performed.
