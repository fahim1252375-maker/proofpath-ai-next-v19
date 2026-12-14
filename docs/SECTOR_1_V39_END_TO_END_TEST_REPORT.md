# V39 End-to-End Test Report

Date: 2026-12-14.

## Current checkout build

- `npm run build` passed: frontend TypeScript, server TypeScript, Vite production build and compiled server build.
- Bundle note: this checkout emits the Three.js runtime as a 742.28 KB minified static chunk (187.43 KB gzip) and retains Vite's >500 KB advisory warning.
- `npm run typecheck:server` passed.
- `npm audit --audit-level=moderate` reported 0 vulnerabilities.
- Fresh disposable PostgreSQL replay applied 66 migrations; second invocation was a no-op.

## Backend tests

- Run without a database: test setup failed due missing `DATABASE_URL`; not counted as a product test result.
- Run against `phaseext_test` disposable PostgreSQL after the configured approval path permitted local loopback: 76 test files and 278 tests passed.
- Frontend library tests in the current checkout: 8 files and 22 tests passed.
- After adding the Student Journey route, `npm run build` passed again and frontend library tests remained 8 files / 22 tests.
- The separate Sector 2 V38 checkout reports 9 files and 26 tests; those tests are not current-checkout evidence.

## Sector 2 evidence boundary

The separate Sector 2 V38 report describes a responsive browser/Axe run, but that evidence belongs to its separate worktree and does not prove this combined checkout. Its authenticated QA was marked blocked. No V39 authenticated end-to-end pass is claimed; backend integration coverage is not equivalent to browser/API end-to-end coverage.
