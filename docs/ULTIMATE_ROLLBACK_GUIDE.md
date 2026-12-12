# ProofPath AI — Ultimate rollback and recovery guide

No deployment or shared database migration occurred in this pass. This guide is a proposed owner-run recovery sequence.

## Application rollback

1. Record the current Render deployment and the approved release SHA.
2. If the new service fails health or authorization checks, use Render's dashboard to restore the previous successful deployment. The last observed deployment before this pass is `dep-dce311utlv9c73dgjh8g` at SHA `d0aefcd4bf42c4327f32f4d9440c7cbf1c05a68e`.
3. Keep auto deploy off. Do not force-push or rewrite branch history.
4. Disable only newly approved feature flags through Render; do not delete secrets without owner direction.
5. Preserve deployment logs, PR checks, release ZIP and checksum.

## Database recovery

1. Before deployment, obtain a verified Neon point-in-time restore or branch snapshot.
2. Render startup applies migrations automatically. Source migrations `0036` and `0037` are pending in shared Neon; their DDL includes usage quota schema, commercial plan/subscription/billing/CRM foundations, triggers and a permanent Free-plan assignment.
3. Do not run ad hoc reverse SQL. These migrations do not have an independently verified down migration. If migration fails after partial work, keep service rollback separate from database recovery and use Neon restore/PITR or a reviewed forward repair with explicit owner authorization.
4. After restore/repair, verify migration ledger, account access, public catalogue totals, private research batch totals, append-only decisions and audit logs.

## Research recovery

No research data was changed. If a future authorized import/publication has a problem, stop publication, preserve ledger/audit/source archive, and use the documented record revision and publication controls. Do not delete or rewrite reviewer decisions; corrections must be appended and supersede prior decisions.
