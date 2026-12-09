# V19 Rollback and Recovery

## Application rollback

Redeploy the previously verified commit from the Render deployment history. Do not force-push or rewrite Git history. Keep the compiled runtime and SQL migrations from the same commit.

## Database recovery

Before any owner-authorized staging migration, export a provider-supported backup or logical dump. If verification fails, stop the service, restore the isolated staging database, and redeploy the previous application commit. Never drop or downgrade shared tables to repair a failed deployment.

## Local rehearsal cleanup

The V19 rehearsal used a disposable loopback PostgreSQL cluster only. It was stopped by the command trap; no shared Docker/PostgreSQL resource was changed. Temporary staging directories are outside the repository and contain synthetic data only.
