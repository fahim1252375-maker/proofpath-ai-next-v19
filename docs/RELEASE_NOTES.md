# V30 Local Work Release Notes

## Added

- Public source-linked `/benchmark` page with audience filtering, methodology, evidence links, current ProofPath implementation states, dependency readiness, and a clearly assumption-based ROI/time scenario.
- Manual pilot enquiry form using the existing rate-limited endpoint, with an explicit storage/no-email notice.
- Competitor evidence register with publisher, source type, URL, access date, statement supported and limitation.
- Browser audit coverage for `/benchmark` and richer color-contrast diagnostics.
- Local workspace contrast fixes for the shared eyebrow accent and Pathfinder stage status.
- Agency/institution workspace UI/API foundation with hashed seven-day invitations, membership roles, assignment controls, scoped append-only student consent and audit events.
- Published-record Evidence Passport showing stored field evidence and public source lineage while withholding internal reviewer identifiers and notes.

## Boundaries

- This is local source work only. No PR, push, deployment, shared database migration, live AI call, email, payment, research approval, import or publication was made.
- Final local checks passed: production build, 48 test files / 211 tests, migrations 0001–0039 plus two no-op reruns, 295 browser checks, 25 Axe routes with zero violations, and a production dependency audit with zero vulnerabilities.
- The historical V30 ZIP in a separate local Git ref was verified against its checksum sidecar; it remains unchanged. Its workspace migration definitions differ from this local branch and must be reconciled before combining.
- Created and verified `release/proofpath-ai-v30-local-review-20261212.zip` from source commit `87cfbc02dd02caa763338c220c427b7a64c6a34e`; SHA-256 `e1ad95dc9bf7093ba57539819c6928f7e008fb1c67f4bcd8371c7429bccfde27`. The archive includes final synthetic browser evidence and the unchanged tracked research handoff with its original checksum; environment files, Git metadata, build outputs and prior release ZIPs are excluded.
- This is an unpushed local branch. No PR, shared Neon migration, Render deploy, live AI/email/payment call, research decision, import or publication occurred.
