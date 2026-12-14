# V31 CI and Security Verification

**Verification date:** 2026-12-12
**Branch:** `codex/github-security-hardening-20261212`
**Base:** `e5cda7468389e28bb4e17cace231c751d6673ca4` (`codex/v9-completion-20261208`)

This report records checks run locally for the V31 repository-hardening change. It does not represent a GitHub Actions, staging, or production run.

## Results

| Check | Result | Evidence or limit |
| --- | --- | --- |
| Client and server typechecks | Passed | Included in `npm run build`. |
| Production build | Passed | Vite emitted a warning that the existing Three.js chunk is larger than 500 kB after minification. |
| Canonical server tests | Passed | 45 test files, 201 tests, against a disposable local PostgreSQL 17.6 database. |
| Database migrations | Passed | All 37 migrations applied; a second run exited successfully with no pending migrations. |
| Full npm audit | Passed | 0 advisories across 301 resolved dependencies at audit time. |
| Production npm audit | Passed | 0 advisories across the production dependency tree at audit time. |
| Lockfile/package consistency | Passed | `npm ls --all --depth=0` reported the locked direct dependency tree without missing or invalid packages. |
| Gitleaks full-history scan | Passed with reviewed baseline | Initial scan produced 236 `generic-api-key` findings; exact fingerprints are recorded in `.gitleaksignore`. The follow-up full-history scan reported no unbaselined findings. See [scan policy and triage](GITHUB_SECURITY.md#secret-scanning). |
| Workflow and Dependabot YAML | Passed | All three YAML files parsed locally. |
| Git whitespace validation | Passed | `git diff --check` exited successfully. |
| GitHub Actions execution | Not run | No push was authorized; GitHub-hosted job results are unavailable locally. |
| Browser/accessibility suite | Not run | Existing CI did not configure a complete authenticated browser run. The unrelated browser audit is not represented as passing. |
| Staging/production | Not run | No deployment or shared database action was performed. |

The initial unrestricted Vitest discovery also found tests inside the preserved, untracked `release/proofpath-ai-v30-20261212/` extraction. That archived suite targets a different schema. CI now uses Vitest's `--dir server/test` base-directory option, and the canonical 45-file suite passed. The release extraction was not modified.

## Security configuration

- CI and secret scanning request `contents: read`; checkout credentials are not persisted.
- Checkout and setup-node are pinned to full commit SHAs with verified release comments.
- Gitleaks CLI v8.30.1 is downloaded from its official release and checked against the official Linux x64 SHA-256 checksum before use.
- Test migrations run only against the workflow's disposable PostgreSQL service. No production credentials are configured in CI.
- Full dependency audit is set to fail at moderate severity; the production-only audit retains its moderate threshold.
- No dependency versions or lockfile entries were changed for this task.
