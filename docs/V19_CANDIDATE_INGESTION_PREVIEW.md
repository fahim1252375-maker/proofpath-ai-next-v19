# ProofPath AI V19 — Candidate Ingestion Preview

## Purpose

`npm run research:preview` builds a deterministic, local, review-only representation of the supplied research package. It does not call the persistent ingestion API and does not connect to PostgreSQL.

Output directory:

`artifacts/v19/research-ingestion-preview-20261210/`

Files:

- `candidate_ingestion_preview.json` — records, source artifacts, field lineage and quality findings.
- `candidate_ingestion_preview.csv` — compact review queue export.

## Preview result

- Universities: 30
- Programmes: 25
- Scholarships/awards: 16
- Total candidate records: 71
- Open unresolved research items: 52
- Quality findings: 161 review-required findings
- Historical duplicate relationships: 4, unresolved
- NUS conflict: quarantined, `importReady=false`
- `database_written`: `false`
- `import_performed`: `false`
- `publication_performed`: `false`

Every generated candidate has `review_state=review_required`, `verification_status=not_verified`, `import_ready=false` and `public_status=unpublished`. The preview preserves canonical IDs and includes the original research IDs and historical mapping status when a deterministic relationship is present; the complete original-ID list is also emitted in the JSON summary so unmatched historical IDs cannot disappear.

## Workflow alignment

The preview is compatible with migration 0035's review-first shape (`ingestion_batches`, source artifacts, records, lineage and quality findings), but it deliberately stops before `persistIngestionRun`. A future owner-authorized admin session may submit a reviewed payload to `/api/admin/data-lifecycle/batches`; that is a separate database-writing operation and is not part of this phase.

## PASS / BLOCKED / NOT RUN

- PASS — local ZIP parsing, SHA-256 source manifest, candidate counts and review-state generation.
- PASS — explicit no-write/no-publication flags.
- BLOCKED — import approval is blocked until human evidence review and the existing admin authorization gate are satisfied.
- NOT RUN — persistence, catalogue publication and external source refresh.
