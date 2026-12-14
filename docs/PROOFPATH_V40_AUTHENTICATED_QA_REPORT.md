# ProofPath V40 Authenticated QA Report

All browser scenarios used synthetic accounts and disposable local PostgreSQL.

| Workflow | Result | Evidence |
|---|---|---|
| Broad V39 route/API audit | PASS, 332 checks; 25 Axe routes; zero serious/critical findings | `/private/tmp/proofpath-v40-browser-artifacts-final` |
| Student Pathfinder task workflow | PASS, 6 checks | `/private/tmp/proofpath-v40-pathfinder-artifacts-final` |
| Agency CRM owner/counsellor | PASS, 7 checks; responsive at 360, 390, 768, 1024, 1280, 1440; cleanup verified | `/private/tmp/proofpath-v40-agency-artifacts-pass2` |
| Institution operations | PASS, 9 checks; six responsive widths; cleanup verified | `/private/tmp/proofpath-v40-institution-artifacts` |
| Visa and pre-departure | PASS, 7 checks; six responsive widths; cleanup verified | `/private/tmp/proofpath-v40-visa-artifacts` |
| Document Intelligence | PASS; ownership denial, local OCR provenance, human review and revocation; Axe clean; six responsive widths; cleanup verified | `/private/tmp/proofpath-v40-doc-intelligence-artifacts-pass4` |
| Globe performance | PASS; deferred load, 1 reduced-motion frame, visible animation, zero off-screen frames, Axe clean, responsive | `/private/tmp/proofpath-v40-atlas-artifacts-pass` |
| Catalogue shortlist/comparison | PASS, 6 checks; authenticated persistence for university/programme saves and all three comparison types | `/private/tmp/proofpath-v40-academic-artifacts-final4` |

The suite tested admin-route/API denial for a student. Tests used local OCR and synthetic records; they do not constitute live external-provider verification, legal review, or an independent penetration test. The requested 1920px viewport is not included in the focused smoke scripts; width coverage shown above stops at 1440px. Some earlier harness attempts failed because selectors were stale or a browser dialog required confirmation; final passing runs are listed above, not those attempts.
