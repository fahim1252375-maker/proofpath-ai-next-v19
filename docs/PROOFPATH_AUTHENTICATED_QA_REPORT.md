# Authenticated QA Report

Date: 2026-12-14 (Asia/Dhaka)

All browser runs used local loopback services, synthetic `proofpath.invalid` accounts and disposable local PostgreSQL databases. Student and Administrator sessions were created and verified independently.

## Full route audit

- PASS: 295 route/viewport checks; zero failures.
- PASS: 25 Axe-enabled routes; zero serious or critical accessibility findings.
- PASS: Student requests to protected Admin routes and APIs were denied.
- Responsive public, Student and Admin routes were captured at 360, 390, 768, 1024, 1280 and 1440 px where configured.
- Evidence: `artifacts/v41-v45/browser-release-final2/browser-audit.json` and adjacent screenshots.

## Focused browser workflows

| Workflow | Result | Evidence |
|---|---|---|
| Calendar Settings eligibility and Admin isolation | 6 checks PASS; role scans clean | `artifacts/v41-v45/browser/calendar-settings-smoke.json` |
| Intelligence, scholarship matching and Pathfinder evidence | 11 checks PASS; six widths; light/dark Axe | `artifacts/v41-v45/browser-rerun/intelligence-matching-final7/` |
| Pathfinder task persistence and ownership | 6 checks PASS | `artifacts/v41-v45/browser-rerun/pathfinder-tasks-final/` |
| Agency CRM | 7 checks PASS; six widths; cleanup verified | `artifacts/v41-v45/browser-rerun/agency-crm-final/` |
| Institution operations | 9 checks PASS; six widths; cleanup verified | `artifacts/v41-v45/browser-rerun/institution-operations-final/` |
| Visa and pre-departure prompts | 7 checks PASS; six widths; cleanup verified | `artifacts/v41-v45/browser-rerun/visa-predeparture-final/` |
| Document Intelligence | 6 checks PASS; ownership denial, local OCR, consent, human review, erasure/audit, Axe, six widths and cleanup | `artifacts/v41-v45/browser-rerun/document-intelligence-final2/` |
| 3D Atlas performance | 6 checks PASS; deferred chunk, reduced-motion single frame, offscreen suspension, Axe and six widths | `artifacts/v41-v45/browser-rerun/atlas-performance-final2/` |
| Academic shortlist/comparison | 6 checks PASS | `artifacts/v41-v45/browser-rerun/academic-shortlist/` |

These checks are synthetic local browser evidence, not live-user research, provider verification, legal advice or an independent security assessment. The Document Intelligence browser test now awaits the asynchronous revoke response before reading persisted state and verifies the audit entry.


## Verification status

- **Implemented:** Report records QA results; no production code is created by this document.
- **Locally tested:** Local synthetic Student/Admin browser suites PASS.
- **Authenticated browser tested:** 295 route/viewport checks, 25 Axe routes; zero failed/serious/critical findings.
- **Provider sandbox tested:** Not tested.
- **Staging verified:** Not verified.
- **Production verified:** Not performed.
- **Blocked:** External user/device study and owner-authorized staging QA remain pending.
