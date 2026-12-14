# ProofPath V40 Owner Action Register

| Owner action | Why it is required | State |
|---|---|---|
| Review and approve V40 draft PR against `codex/v9-completion-20261208` | Human code review and release governance | Pending delivery |
| Supply sandbox merchant credentials and approve an isolated SSLCOMMERZ sandbox test | No provider transaction can be validated without authorized merchant configuration | Blocked |
| Select/configure private object storage and ClamAV operations | Local/fake adapters do not verify a live bucket or scanner | Blocked |
| Verify sender domain and authorize a controlled provider test email | Provider acceptance and mailbox delivery are distinct; no real email was sent | Blocked |
| Register Google/Microsoft OAuth apps and authorize minimal scopes | Calendar sync requires owner-controlled OAuth configuration | Blocked |
| Approve AI provider/model, limits, and any paid use | No live provider call or paid usage was authorized | Blocked |
| Approve retention periods, legal hold policy, and privacy contact process | No legal retention periods may be inferred by engineering | Blocked |
| Commission an independent authorized penetration test | Local QA is not a pen test | Required before production |
| Approve production infrastructure, backup, alert, and worker schedules | No production schedules or services were modified | Required before production |
| Review globe chunk budget and authorize the chosen optimization target | Current scene chunk exceeds Vite warning threshold | Open engineering follow-up |
