# Data and Evidence Model

## Categories and intended use

| Data | Use | Boundary |
|---|---|---|
| Public university/programme/scholarship catalogue | Discovery, comparison and grounded answers | Only records published through catalogue safeguards should appear in student retrieval |
| Research candidates, sources, lineage and review decisions | Internal evidence review and governance | Private; not a public catalogue or student AI context |
| Account profile, tasks, saved items, applications and plans | Personal student workflow | Authenticated account scope in the current model |
| Agency workspace membership and sharing consent | Optional student/counsellor planning collaboration | Membership grants no planning-data access; adult-classified students choose scopes; counsellors must be assigned; institutions and analysts receive no individual study summary |
| Workspace consent history | Audit grants and withdrawals by workspace-membership instance | Append-only, monotonic sequence; removal and re-invitation require fresh consent; account deletion cascades the subject's history |
| Uploaded documents and extracted text | Student document workspace | Sensitive; do not automatically attach to Copilot; provider processing needs explicit consent and review |
| Contact and pilot enquiries | Manual follow-up | Stored for manual review; no automatic email or meeting is implied |
| AI usage metadata | Quota and operations reporting | Usage metadata is recorded; avoid logging prompt secrets or full document content |

## Evidence passport fields

Existing modules preserve source references, candidate lineage, reviewer decisions and published-record metadata in separate workflows. The public field-level Evidence Passport remains partial. A complete passport should show exact field value, official URL/publisher, capture/access date, source hash where available, reviewer identity/decision/time, conflicting or superseded evidence, and last-verified/freshness state. Do not infer a missing value from an unrelated entity or publish unresolved candidates.

## Retention and consent

Current privacy and retention pages describe account export/deletion and document handling in source. Provider backups, logs, statutory retention, cross-border processor terms and production configuration were not independently verified. Local workspace routes support export of a user's membership and consent history; account deletion closes any workspace left without an owner. The local feature is not deployed and requires owner verification processes, adult age assurance and independent security/legal review before real organization use.
