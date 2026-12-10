# V21 Source Reconciliation and Research Asset Audit

Date: 2026-12-10 (Asia/Dhaka)

## Source of truth

- Repository root: `proofpath-ai-next-v19` in the supplied workspace.
- Audit base: `codex/v9-completion-20261208` at `9e3efabdbbcddec97845fadbbd0f717bdbc3f302`.
- At audit time the worktree was clean. `git ls-remote` confirmed the GitHub branch tip matched that commit.
- V21 work is isolated on `codex/v21-full-product-20261210`, created from the audited commit. This new branch is the source of this execution; it does not rewrite the expected branch.
- Render staging service `proofpath-atlas-staging-onma` uses this repository and the expected V9 branch, with auto-deploy disabled. Its latest live deployment is `526b591d4415182c145719ee207dd865211a666a` (`dep-dcdbc7e8bjmc73a1aas0`), so it does not contain the V21 work.

## Research package findings

- The 71-row review-only preview is present at `research-preview/candidate_ingestion_preview.json` and `.csv`. Its JSON SHA-256 is `55bb3d0621ef09cc078c5a3d9dc20598c7fd43dbadaf7d77dc94a427594a2f64`. It retains 30 universities, 25 programmes and 16 scholarships/awards. The retained inventory reports 813 lineage entries, 161 quality findings, 52 unresolved items, four historical duplicate relationships and one quarantined NUS conflict. These values describe the preserved package, not approval or publication.
- The original 44-file handoff ZIP (`final-handoff.zip`) and its separate checksum are absent from the parent directory and this clone. The preview records a claimed source ZIP digest, but the missing archive prevents independent verification or byte-for-byte recovery.
- Historical Slice 6.3 workbench is present at `catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207/`; its supplied `SHA256SUMS.txt` checks pass. It is a 12-candidate historical pilot, not the full 71-candidate handoff.
- Historical Slice 6.19 `run_manifest.json` is present and was inspected. SHA-256: `1e6248dbe7aa5f4c81624cd548cd59d77874bf1b43fe671478ed05a22c1e01fb`. The parent copy has the same hash. It documents a review-only run (`databaseWritten=false`), but references Slice 6.2 and other inputs absent from the current checkout; it is not proof those inputs are recoverable.
- A new V21 offline ingestion run was written under a unique, timestamped directory. It consumed five surviving inputs and produced 629 parsed/normalized/valid rows, 175 duplicate findings, 546 review-required findings and 8,269 lineage rows. `databaseWritten=false`. The historical 6.19 manifest and other originals were not overwritten.
- The V21 reconstructed evidence bundle combines surviving source artifacts, workbench files, previews, handoff CSVs and clearly labelled derivative outputs. It is not the original ZIP and must not be used as an approval or import manifest.

## Missing assets and evidence

1. Original 44-file 71-candidate handoff ZIP and its separately delivered checksum.
2. Slice 6.2 source CSV and several input files named by the historical Slice 6.19 run manifest.
3. Original retrieval CSV plus development, golden and held-out query-label sets. Retrieval evaluation is therefore blocked; no synthetic evaluation labels or accuracy scores were created.
4. Fresh field-level official source review for 52 unresolved research items and named human decisions for duplicate/conflict resolution.

## V21 changes relevant to reconciliation

The offline ingestion input list now uses surviving source files. New ingestion runs receive unique V21 output directories. The MCP search path uses the surviving review-only preview and returns no fabricated citations or import readiness. The RAG evaluator records a blocked status when its required labelled datasets are missing. These changes preserve the review boundary and do not write to a database.
