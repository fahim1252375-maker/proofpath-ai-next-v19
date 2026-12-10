# ProofPath AI V19 — Administrator Review and Research Closure

Date: 2026-12-10 (Asia/Dhaka)

## Executive verdict

**PASS — local review surface and evidence package are ready for owner review.**

**BLOCKED / NOT RUN — authenticated staging/browser verification and any persistent reviewer decision or catalogue import.** The new surface is intentionally read-only and no database write was made.

## Administrator route audit

All administrator navigation is nested below the authenticated `/app` shell. The server's `/api/admin` router applies `requireAdmin`; the historical reviewer router and the new V19 research-review router each apply both `requireAuth` and `requireAdmin`. Mutating catalogue routes retain CSRF protection in their existing implementations.

| UI route | Surface | Server contract | Status |
| --- | --- | --- | --- |
| `/app/admin/completion` | Project Completion | `/api/admin/completion` | PASS — existing route retained |
| `/app/admin` | Opportunity review | `/api/admin/audit`, `/api/admin/opportunities/*` | PASS — admin router protected |
| `/app/admin/catalog` | Catalogue records | `/api/admin/education/*` | PASS — admin router protected |
| `/app/admin/catalogue-ops` | Catalogue Operations | `/api/admin/catalogue/verification`, `/api/admin/catalogue/records/*` | PASS — existing CSRF-protected mutations retained |
| `/app/admin/catalogue-review` | Historical reviewer workbench | `/api/admin/catalogue-review/workbench` | PASS — explicitly labelled Slice 6.3 / 12 candidates |
| `/app/admin/research-review` | V19 research review | `/api/admin/research-review/packet` | PASS — new read-only 71-candidate surface |
| `/app/admin/requirements` | Requirements editor | `/api/admin/requirements/*` | PASS — existing admin router protected |
| `/app/admin/scholarships` | Scholarship review | `/api/admin/scholarships/*` | PASS — existing admin router protected |
| `/app/admin/contact` | Contact inbox | `/api/admin/contact-messages/*` | PASS — existing admin router protected |

The route matrix was verified from `src/App.tsx`, `src/components/Workspace.tsx` and `server/src/app.ts`. No student route was added to the admin API, and no public route exposes the review packet.

## Historical Slice 6.3 workbench

The required directory is present at:

`catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207/`

The packet contains 53 files. `SHA256SUMS.txt` recomputes with no failures, and all 35 entries in `snapshot_hash_manifest.json` validate against their retained snapshot artifacts. Its inventory remains the older 12-candidate pilot (8 canonical identities, 35 claims, 35 source artifacts and 4 duplicate relationships). The API response now includes an explicit dataset label and note that this packet is not the V19 inventory.

## V19 review surface

The new administrator-only read-only packet joins the generated preview with the preserved handoff CSVs:

- `research-preview/candidate_ingestion_preview.json` and `.csv`
- `research-handoff/CUMULATIVE_SOURCES.csv`
- `research-handoff/CUMULATIVE_FIELD_EVIDENCE.csv`
- `research-handoff/BATCH1_UNRESOLVED_QUEUE.csv`
- `research-handoff/BATCH1_DUPLICATE_RESOLUTION.csv`
- `research-handoff/NUS_CONFLICT_RECONCILIATION.csv`

The packet preserves the verified inventory counts: 30 universities, 25 programmes and 16 scholarships/awards (71 total). Each row exposes original research ID, canonical identity, source metadata, field evidence, lineage, quality findings and review signals. Historical sources are marked as not reopened where applicable; the NUS conflict remains quarantined.

The protected `/api/admin/research-review/import-plan` endpoint emits a non-promoting plan for every candidate. The browser review surface also supports local-only decision drafts; a draft requires an exact source reference, a 64-character SHA-256 and an evidence-based rationale. Reviewer identity remains authenticated-session-derived for any future persistence and is never accepted as a self-entered name.

Governance is deliberately non-promoting:

```text
review_required: 71
verified: 0
import_ready: 0
approved: 0
published: 0
database_written: false
import_performed: false
publication_performed: false
```

Filtered CSV and complete JSON exports are generated in the browser from the read-only packet. They do not call a persistence endpoint.

## Validation evidence

| Check | Result |
| --- | --- |
| `npm run research:preview` | PASS — 71 rows, 52 unresolved items, 161 quality findings, no writes |
| `npm run typecheck` | PASS |
| `npm run typecheck:server` | PASS |
| `npm run build` | PASS |
| Safe non-DB Vitest suite | PASS — 26 files / 107 tests |
| Slice 6.3 SHA-256 and snapshot verification | PASS |
| `git diff --check` | PASS |
| Reviewer-ledger DB integration suite | BLOCKED — deliberate `DATABASE_URL is required` guard; shared DB was not touched |
| Authenticated admin browser QA on Render | NOT RUN — no owner browser session supplied and this commit is not deployed |
| Catalogue import/publication | NOT RUN by policy |

Read-only live checks on the current Render service returned HTTP 200 for health, readiness and the three public catalogue endpoints; each catalogue response was empty. An unauthenticated request to the administrator research-review API returned HTTP 401.

The production build still reports the pre-existing large client chunk advisories (`index` approximately 512 kB and `OrbitalAtlas` approximately 552 kB); these are optimization warnings, not build blockers.

## Security and data-governance boundaries

- `requireAuth` and `requireAdmin` remain mandatory for all admin APIs.
- No credentials, tokens, student documents or provider calls were added.
- `REVIEW_DECISION_LEDGER_ENABLED` was not enabled and no reviewer decisions were persisted.
- All 71 V19 records remain review-required and unpublished.
- Historical duplicates were not merged; the NUS conflict was not resolved automatically.
- Neon, Render, Docker resources, migrations and deployment state were not modified.

## Next owner action

Deploy the reviewed branch through the existing Render workflow, then use the authenticated owner/admin browser session to verify every row in the matrix above. Keep the ledger feature flag disabled until named human decisions, exact source/hash checks and an independently approved import plan are complete.
