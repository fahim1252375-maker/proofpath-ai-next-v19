# ProofPath AI — Ultimate staging deployment guide

This is a reviewed checklist, not deployment approval. No Render settings or deployments were changed in this completion pass.

## Current staging state

- Render service: `proofpath-atlas-staging-onma`.
- Connected repository/branch: `fahim1252375-maker/proofpath-ai-next-v19` / `codex/v9-completion-20261208`.
- Auto deploy: off.
- Latest observed live deploy: `dep-dce311utlv9c73dgjh8g`, SHA `d0aefcd4bf42c4327f32f4d9440c7cbf1c05a68e`.
- `/api/health` and `/api/health/readiness` timed out on this pass.
- Render start command: `npm run db:migrate:compiled && npm run start:compiled`.
- Connected Neon database is through migration `0035`; source has two pending migrations.

## Source migration inventory

There are 37 ordered SQL migrations in source. This pass added no migration. Neon has applied `0001` through `0035`; `0036` and `0037` remain pending.

```text
0001_initial.sql
0002_allow_reviewer_account_deletion.sql
0003_comparison_items.sql
0004_contact_messages.sql
0005_education_catalog.sql
0006_scholarships.sql
0007_application_portals.sql
0008_test_planner.sql
0009_study_budgets.sql
0010_research_and_saved_searches.sql
0011_student_pathfinder.sql
0012_pathfinder_country_json.sql
0013_requirement_not_applicable.sql
0014_catalogue_imports.sql
0015_source_review_schedule.sql
0016_catalogue_record_revisions.sql
0017_catalogue_revision_archive.sql
0018_scholarship_archive_status.sql
0019_cv_studio.sql
0020_saved_search_and_research_integrity.sql
0021_global_catalogue_architecture.sql
0022_catalogue_source_parent_integrity.sql
0023_global_bundle_import.sql
0024_global_bundle_requirements_file.sql
0025_deferred_catalogue_source_references.sql
0026_phase_d_extension.sql
0027_phase_d_extension_enforcement.sql
0028_ai_usage_events.sql
0029_ai_intelligence.sql
0030_application_document_os.sql
0031_account_security.sql
0032_document_consent_revocation.sql
0033_reviewer_decision_ledger.sql
0034_catalogue_lifecycle_and_readiness_idempotency.sql
0035_persistent_ingestion_staging.sql
0036_cloudflare_ai_usage_and_free_quota.sql
0037_commercial_crm_pilot_foundations.sql
```

## Before an owner-authorized deploy

1. Review the feature branch diff, draft PR, CI, and exact merge SHA.
2. Review `0036_cloudflare_ai_usage_and_free_quota.sql` and `0037_commercial_crm_pilot_foundations.sql`, including lock duration, constraints, triggers, seeded Free plans and rollback/PITR plan. The current deployment command can apply these during startup.
3. Take/verify a recoverable Neon point-in-time restore or branch snapshot. Rehearse migrations on a disposable clone first.
4. Confirm the owner has configured only the intended server-side secrets via Render. Do not include values in logs/chat/Git.
5. Manually deploy the exact approved merge SHA to staging only after the migration approval is explicit.
6. Check `/api/health`, `/api/health/readiness`, migration ledger, integration readiness as admin, student/admin separation, research invariants and public counts.
7. Make live provider calls only after separate owner approval and account/quota verification. Do not publish candidates during deployment.

## Environment names

Names present in source/documentation include `DATABASE_URL`, `SESSION_SECRET`, `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`/`OPENAI_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_API_KEY`/`RESEND_API_KEY`, `UNIVERSITY_DISCOVERY_ENABLED` and `TAVILY_API_KEY`. This is an inventory of names, not proof that values exist or are valid. No payment-provider secret names are implemented because payment is not live.
