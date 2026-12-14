# Authenticated Browser QA Report

**Environment:** local compiled application on loopback; synthetic students, agency owners/counsellors, institution owners/staff and admin fixtures; disposable PostgreSQL only. No real account or hosted staging session was used.

- Final broad browser matrix: **332 checks, 0 failures**, 25 accessible routes, zero serious/critical Axe findings, and Student denial of admin route/API access. Responsive matrix includes 360, 390, 768, 1024, 1280, 1440 and 1920 px where configured.
- Focused smoke results: Student shortlist/comparison 6 checks; intelligence matching 11; Pathfinder tasks 6; Agency CRM 7; Institution operations/student portal 9; visa/pre-departure 7; Document Intelligence 5; calendar settings 6; Atlas performance 7; commercial roadmap 27 feature capabilities.
- Focused routes tested six widths from 360 through 1440 px. Tests checked tenant/role boundaries, CSRF-backed actions, state persistence, evidence/source display, private-file metadata, consent behavior, and synthetic-data cleanup where supported by each harness.
- The commercial roadmap route had 0 Axe violations and 0 runtime errors. Focused Pathfinder route had 0 Axe findings across light and dark themes. Document Intelligence reported no cross-student or anonymous access.
- The V40/V41–V45 checkpoints are historical evidence, not represented as fresh hosted QA. Hosted Student/Admin browser testing remains blocked until database isolation and approved test accounts are available.
- Final broad artifact: `artifacts/final-free-readiness-20261214/browser/ultimate-final/browser-audit.json`; focused artifacts are in the same local directory tree and excluded from source commits.
