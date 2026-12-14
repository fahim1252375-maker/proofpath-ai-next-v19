# End-to-End and Test Report

Date: 2026-12-14 (Asia/Dhaka)<br>
Branch: `codex/proofpath-final-launch-readiness-20261214`
Implementation commits: `f1e4cec1fe6fa6080bfcd9d85cd3561544a35d85`, `43f7ee14d522e61e804f37e3c5530a144aa5c42d`<br>

## Current verification

- `npm run test:server`: 83 files passed, 1 skipped; 303 tests passed, 2 skipped (loopback-only disposable PostgreSQL).
- `npm run build`: client TypeScript, server TypeScript, Vite production build and compiled server build passed.
- `npm audit --audit-level=moderate`: 0 vulnerabilities.
- `git diff --check`: passed.
- Fresh migration replay 0001–0068, upgrade 0067→0068, migration no-op and 68-migration backup/restore passed.

The first test command ran without `DATABASE_URL`; 40 suites failed during module setup and 44 files completed (178 tests passed). This precondition error was fixed by using the dedicated loopback database; the complete rerun passed. The production build retains the existing 543.62 kB / 134.75 kB gzip lazy 3D-scene warning.

Inherited V41–V45 browser and service checks are described separately and are not counted as runs in this report. No external live provider calls occurred.
