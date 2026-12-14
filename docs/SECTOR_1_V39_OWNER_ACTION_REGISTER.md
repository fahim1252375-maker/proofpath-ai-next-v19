# V39 Owner Action Register

| Owner action | Required before | Notes |
|---|---|---|
| Approve plan prices, currency, tax/invoice and cancellation terms; provide sandbox merchant credentials securely | Payment sandbox verification | No live charge is permitted by this work. |
| Select private S3/R2 provider; provide least-privilege bucket and endpoint configuration through secret management | Object storage verification | Keep bucket private; set upload size policy and abandoned-object lifecycle. |
| Provide isolated ClamAV service and approve safe EICAR fixture test | Malware worker activation | Do not enable clean-state processing without scanner health verification. |
| Approve sender domain/test recipient and configure provider/bounce webhooks | Email delivery verification | Provider acceptance does not prove inbox delivery. |
| Select Google or Microsoft Calendar and approve OAuth app/scopes | Calendar synchronization | No OAuth app was activated. |
| Approve AI provider/model, privacy policy, quota and cost cap | Live inference | No paid provider request was made. |
| Supply human-labelled query/answer/citation set | RAG quality score | Synthetic fixtures are software tests only. |
| Approve legal retention schedule, lawful-contact rules and deletion scope | Automated retention | Current policy drafts are disabled; dry run only. |
| Complete reviewer checks of official university/government/visa evidence | Publication | No candidate or visa fact was published here. |
| Reconcile Sector 1 and Sector 2 branches, run role-authenticated integration, review and merge PR | Integrated release | No PR exists yet. |
| Configure production backups, restore checks, monitoring, alerting and scheduled workers | Production operations | No production Render schedule was changed. |
| Commission independent penetration test and resolve findings | Production release | No penetration test is claimed. |
