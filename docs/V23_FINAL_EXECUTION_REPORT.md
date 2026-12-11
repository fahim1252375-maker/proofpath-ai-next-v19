# ProofPath AI V23 — final execution report

**Executive verdict: PARTIAL.** V23 is implemented and locally verified, but normal PR review/merge, the Render deployment, and the owner-admin staging flow remain gates. No shared Neon write or Render deployment occurred.

## Git and pull request

- Source branch: `codex/v23-full-product-20261211`
- Target branch: `codex/v9-completion-20261208`
- Target commit reconciled before work: `c5cef293346036289e11f10d054f6883d4fcd51b`
- Draft pull request: [#3](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/3), into `codex/v9-completion-20261208`. CI started on the initial PR head.
- Initial implementation/evidence commit: `6b891d6a09de36b1e74c6d13cb4be56ae40baa18`; the documentation follow-up will advance the PR head.
- Merge commit: none; the V23 PR must receive normal review and merge before the attached execution prompt permits deployment.
- Final release ZIP: not created. The prompt requires that archive to come from the exact deployed merge commit. A separate PR-review candidate archive has been prepared from the pushed source and its checksum verified. It is clearly labeled as non-release; the final release ZIP still requires the deployed merge commit.

## Source and implementation

The supplied V23 package SHA-256 is `c9f201292033904ce2cab151136f660bcd5ba3b2c3bae3c9eb09aa12ba2eb14f`. The recovered original research handoff ZIP is SHA-256 `1aa5ff28554dab9c6a3adf40416278431bf6a309345f00c3b17bd0dfe9dfa2ec`; all 44 embedded-manifest files, the pinned preview, and nine source artifacts are checked before staging.

V23 implements admin-only, CSRF-protected, idempotent staging into private ingestion tables. It preserves 30 university, 25 programme, and 16 scholarship/award candidates; 9 sources; 813 lineage rows; and 161 quality findings. All candidate states remain `review_required`, lineage remains `human_review_required`, and the operation has no write path to public catalogue tables. A historical CSV mirror difference is recorded and the verified archive remains authoritative.

Additional fixes address the Express 5 production SPA fallback and the mobile/tablet workspace-search accessible name. Migration SQL is unchanged. Environment configuration is unchanged. The only package change is a direct `fflate` dependency used for ZIP integrity verification.

## Build, tests, and database rehearsal

- Dependency installation: `npm ci --include=dev --no-audit --no-fund` passed.
- Build: `npm run build` passed, including client and server typechecks and production compilation. Vite retains the 742.28 KB Three.js chunk advisory; the globe remains deferred.
- Automated tests: `npm run test:server -- --fileParallelism false --reporter=dot` passed **37 files / 163 tests** on disposable PostgreSQL 17.6.
- Migrations: a fresh disposable database applied `0001`–`0035`; a second run was a no-op. V23 adds no migration.
- Backup/restore: a 229,971-byte schema dump restored to a separate disposable database with 35 migration rows and 91 public tables.
- Audits: `npm audit --omit=dev --audit-level=moderate` and `npm audit --audit-level=high` each reported zero vulnerabilities.
- Secret scan: Gitleaks found zero matches in V23-changed files. A full historical-tree scan reported 235 generic-key heuristic matches confined to retained research/evidence field names such as `field_key`, `field_keys_associated`, `observed_historical_keys`, and `api_mapping`; the historical evidence was preserved unchanged.

## Browser QA

Against the rebuilt Vite production bundle and compiled Express runtime on loopback (local session-cookie settings) with a disposable database, the Playwright run passed:

- 68 routes and **410 route checks** at 360, 390, 768, 1024, 1280, and 1440 px; zero route failures or horizontal overflow.
- **12 interaction checks** covering metadata, mobile-nav Escape, feature links, retained search filters/history, lazy globe load, and research API authorization.
- **42 Axe scans with zero violations**.
- Zero page errors, console errors, or unexpected HTTP failures.
- Synthetic student registration/login passed. Student packet access returned 403; anonymous packet access returned 401. No admin-auth bypass was used.

Machine-readable evidence is in [`docs/evidence/v23/browser-qa.json`](evidence/v23/browser-qa.json). The real owner-admin browser flow was not run because V23 is not deployed and no owner session was available.

## Shared environment and research state

- Render service `srv-dccp0n59el5s73ckac2g` remains on deployment `dep-dcdmk167bikc73es9d7g`, commit `c5cef293346036289e11f10d054f6883d4fcd51b` (V22). Automatic deployment is disabled. No deployment or configuration change was made.
- Neon staging was inspected read-only: 35 migrations; public catalogue and private ingestion tables were empty. No snapshot or scheduled snapshot was available. No shared write was made; the V23 packet has **not** been staged in shared Neon.
- Source research still reports 52 unresolved items, four historical duplicate relationships awaiting human decisions, the NUS conflict quarantined, and zero verified/import-ready candidates. No records were approved, imported, or published.
- OpenAI was not live-tested and its key name was absent from the observed Render environment key list. Resend key names were present, but credential validity, sender verification, and delivery were not tested. No email or paid AI call was made. Local Tesseract is installed; this does not prove deployed OCR capability, so OCR remains unverified/manual-only.
- ZAP was not installed locally and no ZAP image was available; DAST was not run. No physical-device or screen-reader test was available.

## Remaining owner actions

1. Review and merge the V23 draft PR through GitHub's normal review process. This cannot be self-approved or bypassed under the attached execution prompt.
2. Manually deploy the exact merge SHA to Render and record its live deployment ID. See [`V23_DEPLOYMENT_GUIDE.md`](V23_DEPLOYMENT_GUIDE.md).
3. Open an authenticated owner/admin browser session after deployment. Stage the packet once through the UI, repeat once to verify idempotency, and confirm 1 batch / 9 sources / 71 records / 813 lineage / 161 findings plus all required review states and unchanged public tables.
4. Generate the final ZIP and checksum from that deployed merge commit only; the review candidate ZIP is not a release artifact.
5. Run the staging ZAP baseline and complete provider/operational owner checks (email test sink, AI approval/credential, deployed OCR capability, monitoring and backup/snapshot policy) before any production-readiness claim.

The public catalogue remains empty until evidence is current, blockers are resolved, and a separate owner approval authorizes an exact import manifest.
