# Owner Action Register

1. Review the Draft PR and its exact source commit; merge only through the normal owner review process.
2. Before any staging deployment, privately verify Render's effective `DATABASE_URL` and linked environment groups point only to the isolated Neon staging branch; check storage configuration, backup and rollback. Approve the exact commit separately.
3. Configure persistent S3/R2-compatible storage, malware scanner availability, email domain/provider, AI provider, calendar OAuth and payment sandbox through owner-controlled provider dashboards. Do not paste secrets into chat.
4. Restore the authoritative Slice 6.2 catalogue CSV, Slice 6.20 golden/held-out query sets, and Slice 6.23 calibration data; verify archive manifest and hashes before evaluation.
5. Complete genuine human evidence review for each candidate using the protected reviewer workflow. Keep conflicts/unverified records unpublished.
6. Arrange legal/privacy review and independent penetration testing using the accompanying [scope template](19_PEN_TEST_SCOPE_TEMPLATE.md).
7. After isolation approval, test staging with synthetic Student/Admin accounts, migrations, health/readiness, uploads/downloads, queue/worker status, backup/restore, notifications and provider sandboxes.
8. Review live business policies: privacy, terms, retention, AI notice, refunds, support, billing and institution-facing commitments. No prices, partnerships or guarantees were invented in this work.
