# Owner Action Register

Date: 2026-12-14 (Asia/Dhaka)<br>
Branch: `codex/proofpath-final-launch-readiness-20261214`
Implementation commits: `f1e4cec1fe6fa6080bfcd9d85cd3561544a35d85`, `43f7ee14d522e61e804f37e3c5530a144aa5c42d`<br>

1. **Review and merge:** Inspect the feature branch diff and its draft PR/checks; merge only through normal owner review.
2. **Prove staging isolation:** In Render, privately verify the effective `DATABASE_URL`, linked environment groups, storage and credentials all target a dedicated staging boundary. Do not paste secrets into chat. Confirm Neon branch identity and absence of production/shared data.
3. **Approve release:** Confirm a current backup and rollback method, then authorize a specific staging commit before any deploy (the service start command runs migrations).
4. **Recover RAG evidence:** Supply the original Slice 6.2 catalogue CSV and Slice 6.20/6.23 labelled evaluation files. Preserve hashes and separate golden, development and held-out datasets.
5. **Provider activation:** Configure owner-approved sandbox credentials and quota/cost limits in provider dashboards for storage, cloud AI, email, calendars and payment. Provide only non-customer test accounts through approved channels.
6. **Human research review:** Review evidence/conflicts and make genuine decisions through the authenticated reviewer workflow; no candidate approval or catalogue publication was performed here.
7. **Governance:** Obtain counsel review and owner approval for privacy, terms, document handling, refund, AI disclosure, support and plan/pricing policies.
8. **Assurance:** Arrange independent penetration testing and approved Lighthouse/Core Web Vitals plus hosted Student/Admin browser QA after staging is safe.

No action above was silently taken on shared Neon, Render or production.
