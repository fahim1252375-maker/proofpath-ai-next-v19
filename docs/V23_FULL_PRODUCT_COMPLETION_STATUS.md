# ProofPath AI V23 — Full Product Completion status

**Release state: IN PROGRESS — not production-ready.**

V23 begins from the supplied V22 upload-ready source archive (SHA-256 `88fb672c1c42c793ddc40f3b2979b73311cb1996d775de20099a5def0da4cc67`; archive comment `2707ff99d762320baa1281871928fea5b564c4ed`) and the live V22 deployment. It closes the first major data-governance gap: the original 71-candidate research packet can be staged into a persistent, administrator-only review queue without bypassing verification or publication controls. The live deployment commit is a separate Render merge commit listed below; V23 has not been deployed.

## Completed in the V23 source package

- Recovered the exact original research handoff ZIP and verified its 44 manifest file hashes.
- Added runtime source-archive SHA-256 verification.
- Added idempotent, admin-only, CSRF-protected research packet staging.
- Preserved the 71 candidates, 9 source artifacts, 813 lineage rows and 161 quality findings as review-required data.
- Added a visible admin action and database staging status.
- Kept public catalogue writes, approval and publication separate from candidate staging.
- Added a regression test for the expected packet shape and persistence schema.

## Not yet completed

1. Deploy the V23 source to the existing Render staging service.
2. Run `npm ci`, production build, type-check, migration tests and all automated tests in CI.
3. Complete authenticated browser QA for signup, login, admin research review, catalogue operations and all student-facing modules.
4. Stage the 71-candidate packet from the authenticated admin UI and verify the persisted counts.
5. Reopen and refresh historical official sources; resolve the 52 unresolved research items, historical duplicate relationships and quarantined NUS conflict.
6. Record named human reviewer decisions and field-level evidence before any candidate can become verified/import-ready.
7. Promote only eligible records through the separate catalogue review and approval process.
8. Populate and validate the public university, programme and scholarship catalogue using current official sources.
9. Complete production security, accessibility, responsive/mobile, monitoring, backup/restore and operational-readiness checks.
10. Decide whether the staging service should move off Render Free to avoid cold-start delays; no paid plan change has been made.

## Current live baseline

- Render staging URL: `https://proofpath-atlas-staging-onma.onrender.com`
- Live deployment: `dep-dcdmk167bikc73es9d7g`
- Live commit: `c5cef293346036289e11f10d054f6883d4fcd51b`
- Neon project: `proofpath-ai-v19-staging`
- Database: `proofpath_ai_v19`
- The live deployment remains V22 until the V23 source is pushed and deployed.

## Safety rule

Never insert unverified candidates directly into the public catalogue or label them verified for the sake of filling the UI. A zero-result public catalogue is preferable to fabricated, stale or unsupported admission information.
