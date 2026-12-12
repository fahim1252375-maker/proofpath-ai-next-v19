# Contributing

Thanks for taking the time to improve ProofPath AI. The repository is currently a private product codebase with no published open-source license; contact the repository owner before redistributing code or opening a contribution from outside the project team.

## Before changing code

1. Start from the current target branch and create a focused feature branch.
2. Read the relevant architecture and readiness documents before changing security, research, billing or migration behavior.
3. Preserve release ZIPs, source evidence, historical reports and user-owned files. Do not use destructive cleanup or history rewriting.
4. Never commit `.env`, credentials, production/student data, uploaded documents or generated private evidence.

## Development checks

```sh
npm ci
npm run typecheck
npm run typecheck:server
npm run build
```

For server tests, configure `DATABASE_URL` to an isolated disposable PostgreSQL database, apply migrations there, and run:

```sh
npm run db:migrate
npm run test:server -- --reporter=dot
```

Do not run tests or migration rehearsals against production or shared staging. The CI workflow provisions its own PostgreSQL service and runs migrations, build, server tests and the production dependency audit.

## Data and security expectations

- Prefer official, current sources for education facts. Keep unknown or conflicting information unresolved; search results are not verified records.
- Do not approve, import or publish research automatically. Preserve source URLs, access dates, hashes, lineage and human decisions.
- Keep user data account-scoped and research review data administrator-only. Add server-side authorization tests for new sensitive endpoints.
- Keep provider credentials server-side. Do not send private documents to third parties without appropriate consent.
- Add new database changes as forward migrations. Do not edit a migration already applied to an environment; add a new migration instead.
- Avoid enabling paid services, production email, external APIs, shared database writes or deployment as part of routine local development.

## Pull requests

Use the pull request template. Describe the user-visible change, relevant security/data considerations, migrations and rollback considerations, and exact checks run. Mark checks as not run when they were not run. Include screenshots for UI changes only when captured from the actual application and identify the tested route and viewport.

No contribution SLA, bounty or acceptance guarantee is currently published.
