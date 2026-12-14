# GitHub Security and CI

This repository uses GitHub Actions to check the application and scan repository history. CI runs against an isolated PostgreSQL service created for that workflow. It does not use shared Neon credentials or deploy application code.

## Continuous integration

`.github/workflows/ci.yml` runs `npm ci`, applies database migrations twice against the disposable PostgreSQL 17.6 service, builds the client and server, runs the server test suite, and audits both the complete lockfile and production dependency tree. PostgreSQL credentials in that workflow are test-only values. Browser installation is omitted because the CI test command runs the server suite; the separate browser audit is not configured as a complete authenticated CI test.

The workflow requests read-only repository permissions, disables checkout credential persistence, pins third-party actions to verified full commit SHAs, and cancels obsolete runs for the same ref. Push, pull request and scheduled workflow results are only available after GitHub executes them.

## Dependency updates

Dependabot checks root npm dependencies and GitHub Actions weekly. Minor and patch updates are grouped; major updates remain separate for compatibility review. Pull requests must pass the normal CI checks and receive human review before merge. Do not accept lockfile changes without reviewing the package diff and audit results. Archived release bundles are not configured as active package ecosystems.

## Secret scanning

`.github/workflows/secret-scan.yml` downloads Gitleaks CLI v8.30.1 from the official release and verifies its SHA-256 checksum before scanning the complete Git history. The scanner uses `--redact`; workflow output must never include detected values. The workflow needs only `contents: read` and does not create comments, upload scan reports, or access application credentials.

`.gitleaksignore` contains exact fingerprints from the initial baseline scan, after review of the matching contexts. The 236 baseline matches were generic-detector hits on historical research ingestion identifiers, fixed sample/schema text, and preview-record identifiers; the matches did not have recognized provider-token formats. The allowlist is fingerprint-specific: changes to the reviewed lines or newly introduced matches are scanned normally. Do not add broad path or rule exclusions. Reassess a fingerprint before retaining it if its underlying line changes.

### Handling a finding

1. Do not paste a detected value into an issue, pull request, log, chat, or report.
2. Inspect the finding locally with scanner redaction enabled and determine whether it is a credential, student data, or a benign identifier.
3. For a real credential, notify the repository owner through a private channel and arrange revocation and replacement with the service owner. Do not rotate credentials automatically.
4. Remove exposed credentials from active source through a reviewed change. Rewriting published Git history requires separate owner approval; until then, treat historical exposure as potentially accessible.
5. For a confirmed false positive, add only its exact fingerprint with a short reason and reviewer/date to `.gitleaksignore`; never suppress the whole file or rule.

## Dependency advisories

The workflow runs `npm audit --audit-level=moderate` across the lockfile and repeats that threshold for production dependencies. Audit results are point-in-time registry data. Review the affected package paths and available fixes before changing versions; do not apply `npm audit fix --force` or broad upgrades without compatibility review.

## Release verification

Before a release, confirm the intended commit SHA and branch, review successful CI and secret-scan runs on GitHub, inspect the dependency audit, and verify release artifact checksums. A local pass does not prove that GitHub Actions, deployment, providers, or production services are healthy. Deployment and shared database changes require the relevant owner approval.

## Reporting

Use the private vulnerability reporting guidance in [SECURITY.md](../SECURITY.md). Do not include credentials, student records, or exploit details in a public report.
