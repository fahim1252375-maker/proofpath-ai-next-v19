# ProofPath AI V23 source update

**Release state: implementation prepared; not yet build-verified or deployed.**

V23 adds a safe path to persist the original V19 71-candidate research packet into the private database review queue.

- Restores the original 2026-12-06 research handoff ZIP and verifies its SHA-256 at runtime.
- Adds an admin-only, CSRF-protected, idempotent staging action to the V23 research review page.
- Stages 9 source artifacts, 71 candidates, 813 lineage rows and 161 quality findings.
- Keeps every candidate `review_required`; it does not verify, approve, import into public catalogue tables or publish.
- Preserves three repeated historical `source_id` lineage values with deterministic `#2` field-name suffixes to satisfy the existing database uniqueness constraint without dropping evidence.

See:
- `docs/V23_RESEARCH_REVIEW_STAGING.md`
- `docs/V23_FULL_PRODUCT_COMPLETION_STATUS.md`

**Important:** the live Render service is still on V22. `npm ci` timed out in the preparation environment, so the V23 production build and automated tests have not been run. Do not deploy this package as production-ready until CI/build/tests and authenticated browser QA pass.
