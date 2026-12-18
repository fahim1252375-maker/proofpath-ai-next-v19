# Local Setup Guide

## Requirements

- Node.js 22 and npm.
- PostgreSQL 17 for the API and integration tests.
- Docker Compose is an option for a new local database. Keep local development, disposable QA and shared environments separate.
- Optional: Ollama and an already-installed `qwen3.5:4b` model. The app never downloads a model.

## Start the application

1. Copy the non-secret template and review it:

   ```sh
   cp .env.example .env
   ```

   `.env.example` uses example-only local credentials and disables AI by default. Do not use this file’s database credentials outside local development.

2. Start a separately named PostgreSQL database. Do not reuse or recreate an existing ProofPath Compose database for migration or browser QA; its database and volume may contain valuable local work. For disposable QA, confirm the chosen loopback port is unused, then create a throwaway container with no volume:

   ```sh
   docker run --rm --name proofpath-qa-<unique-id> \
     -e POSTGRES_USER=proofpath_qa \
     -e POSTGRES_PASSWORD=<local-only-password> \
     -e POSTGRES_DB=proofpath_qa \
     -p 127.0.0.1:<unused-port>:5432 postgres:17
   ```

   Set `.env` `DATABASE_URL` to that exact database and port. The container and its data are removed when you stop it. For persistent development data, use a separately named database and volume you have explicitly chosen; do not delete or reinitialize an existing volume.

3. Install dependencies and migrate only the isolated local database you selected:

   ```sh
   npm ci
   npm run db:migrate
   ```

4. Start the API and Vite in separate terminals:

   ```sh
   npm run server
   npm run dev
   ```

   Open <http://127.0.0.1:4174/>. Vite proxies API requests to `127.0.0.1:3001`.

## Optional local Ollama

Keep the Ollama service bound to `127.0.0.1:11434`; do not expose it through LAN binding, a public tunnel or Render. Install both model tags yourself if available:

```sh
ollama list
node scripts/verify-ollama-loopback.mjs
```

In the server-only `.env`, set:

```dotenv
AI_PROVIDER=ollama
AI_MODEL=qwen3.5:4b
AI_FALLBACK_MODEL=qwen3:4b
```

Then run `npm run test:ai:ollama`. The fallback is used when the primary tag is missing; it does not make Ollama available to a hosted server. To return to the guided no-provider fallback, set `AI_PROVIDER=none` and restart the API.

## Verification

```sh
npm run typecheck
npm run typecheck:server
npm run build
npm run test:server -- --reporter=dot
```

Database-backed tests and browser smoke scripts require a disposable local database. Confirm the database host is loopback and the database name is the dedicated test database before running them. Never pass a shared Neon or production connection string to test scripts.

See [AI usage](AI_USAGE_REPORT.md), [migration runbook](MIGRATION_RUNBOOK.md), and [API overview](API_OVERVIEW.md) for additional details.
