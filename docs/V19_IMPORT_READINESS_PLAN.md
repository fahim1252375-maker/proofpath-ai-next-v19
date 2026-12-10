# ProofPath V19 — Import-Readiness Plan (No-Write)

Date: 2026-12-10 (Asia/Dhaka)

## Current staging state

Read-only Neon verification for `proofpath_ai_v19` / `v19-staging` reports:

```text
published universities: 0
published programmes: 0
published scholarships: 0
staged ingestion records: 0
```

The public catalogue is empty because no candidate has been imported, approved or published. This is a governance state, not fabricated catalogue data and not a query fallback.

Read-only live checks against the current Render service returned `200` for `/api/health`, `/api/health/readiness`, `/api/education/universities`, `/api/education/programs` and `/api/scholarships`; the three catalogue responses contained empty arrays. An unauthenticated request to `/api/admin/research-review/packet` returned `401 Authentication required`.

## Candidate scope

The retained V19 preview contains 71 candidates:

- 30 universities
- 25 academic programmes
- 16 scholarships/awards
- 52 unresolved research items
- 161 quality findings
- Historical duplicate relationships retained
- NUS conflict quarantined

All candidates remain `review_required`, `not_verified`, `importReady=false` and unpublished.

## Required transitions

```text
CANDIDATE → VERIFIED → IMPORT_READY → APPROVED → PUBLISHED
```

No transition is automatic. A candidate can move forward only after the preceding gate has evidence, an authenticated administrator decision and an audit event.

## Gate requirements

### CANDIDATE → VERIFIED

- Exact canonical identity and preserved original research IDs.
- At least one authoritative source for the asserted identity.
- Field-level evidence with source reference and SHA-256 artifact hash.
- Bangladesh eligibility represented as known, unknown or conflicting; unknown does not pass.
- Current-cycle status and source freshness assessed.
- Duplicate relationships explicitly decided; no automatic merge.
- NUS conflict independently resolved; quarantine remains until then.
- Named human reviewer decision and rationale.

### VERIFIED → IMPORT_READY

- Required import fields complete.
- Parent university exists and is verified for every programme.
- Source and evidence hashes are present and match retained artifacts.
- No unresolved quality finding that affects identity, eligibility, cycle or funding.
- Idempotency key and stable canonical key prepared.
- Import preview reviewed by an administrator.

### IMPORT_READY → APPROVED

- Separate administrator approval after reviewing the import preview.
- No duplicate/conflict blocker.
- Current official source and cycle evidence still valid.
- Audit event records the authenticated reviewer and rationale.

### APPROVED → PUBLISHED

- Separate publication authorization.
- Final validation passes (parent integrity, source status, lifecycle state and public-safe fields).
- Published record has no private student data and no unverified claims.
- Publication event is auditable.

## What the implementation now provides

- `/api/admin/research-review/packet`: protected, read-only evidence packet.
- `/api/admin/research-review/import-plan`: protected, read-only machine-readable plan.
- `/app/admin/research-review`: candidate search, filters, source inspection, field evidence, quality findings, duplicate/NUS visibility and browser-local decision drafts.
- Exportable CSV/JSON review artifacts and import-readiness plan.
- Existing `/api/admin/data-lifecycle/batches` remains the CSRF-protected persistence boundary for a separately authorized staging write.

Every generated plan reports `database_written=false`, `import_performed=false` and `publication_performed=false`.

## Owner approval gate

No shared Neon write is authorized by this plan. Before staging the packet, the owner must approve:

1. Exact candidate batch and source manifest hashes.
2. Authenticated admin identity and review responsibility.
3. Disposable-database rehearsal evidence for the selected payload.
4. The idempotency key and rollback procedure.
5. A separate authorization for any shared Neon staging write.
6. A separate authorization for approval and publication.

Until those approvals exist, the public catalogue must remain empty and truthful.
