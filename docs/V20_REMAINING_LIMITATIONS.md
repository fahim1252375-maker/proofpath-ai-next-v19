# ProofPath AI V20 — Remaining Limitations

These are evidence-backed limitations, not claims of missing implementation where a check has not been run.

- The public catalogue is intentionally empty. The retained 71 research candidates are not verified, import-ready, approved or published.
- Fifty-two research items and 161 quality findings remain open. Four historical duplicate relationships require individual human decisions; the NUS conflict remains quarantined.
- Authenticated browser QA for student and administrator journeys is blocked until an owner/admin session is supplied. No authentication bypass is acceptable.
- Live OpenAI and OCR calls were not made. The existing adapters and deterministic fallbacks are covered by local tests, but live provider readiness is not claimed.
- Resend readiness is deployment-configured for the staging service, but a verified custom sending domain is still required for production deliverability.
- The Vite build retains known large-chunk advisories (`index` and `OrbitalAtlas` over 500 kB). They do not block the current production build, but mobile performance optimization remains a follow-up.
- Exact GitHub and Render commit parity is not required for the runtime result in this pass: the GitHub tip is a documentation-only descendant of the deployed application commit. The diff contains no application or migration changes.

## Required closure sequence

1. Complete authenticated desktop/mobile browser QA.
2. Review official sources and close the unresolved queue with named reviewers.
3. Produce the exact import-ready SHA-256 manifest.
4. Obtain separate owner authorization for shared Neon import, approval and publication.
5. Re-run public catalogue, matching and student-journey QA after an authorized import.
