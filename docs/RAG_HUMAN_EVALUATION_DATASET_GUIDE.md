# RAG Human Evaluation Dataset Guide

**Status: template only — no human labels or benchmark scores are included.**

Copy [`templates/rag-human-review-template.csv`](templates/rag-human-review-template.csv) to a separately controlled working file after the original catalogue/evaluation packet has been recovered. The checked-in CSV contains only its header. Do not fill it with guessed university facts, generated labels, or candidate records used as a substitute for the missing source handoff.

## Required review protocol

- Keep `case_id` stable and non-identifying; never put a student name, email, or document contents in this dataset.
- Use only `development`, `golden`, or `heldout` split names from an owner-approved evaluation plan. Freeze held-out cases before tuning.
- Mark `answerability` as `answerable` or `no_answer` only after a human checks the source packet.
- Record expected catalogue IDs and claim-level source references from the original verified handoff. Cite exact source/record identifiers; preserve unresolved conflicts as unresolved.
- Capture the retrieved IDs, source references, answer, and citation IDs from the actual run. Do not manually improve a generated response before scoring it.
- Human reviewers should score faithfulness, answer relevancy, retrieval correctness, and citation correctness from 1–5, with notes for unsupported claims. Use a pseudonym in `reviewer_pseudonym`; keep reviewer identity separately under access control.
- Record access date and source hashes in the source packet, not in place of the human assessment.

## Metric interpretation

The existing `npm run rag:evaluate` computes reproducible lexical retrieval diagnostics when its original catalogue CSV and versioned query labels are present. It currently reports `BLOCKED_MISSING_RETRIEVAL_DATASET_OR_LABELS` with `scores: null` and performs no database write, import, or publication. The template prepares human assessment for faithfulness, answer relevancy, retrieval correctness, and citation correctness; those scores remain unreported until completed by reviewers.

Do not combine development calibration with held-out results. Report answerable retrieval separately from correct abstention on no-answer prompts. A valid citation URL or SHA-256 format is not proof that a cited page supports the associated claim.
