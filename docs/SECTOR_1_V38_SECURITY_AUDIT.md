# V38 Security Review and Threat Model

Scope: local review of V38 backend additions and relevant existing controls. This is not a penetration test, compliance certification, or production configuration review.

## Assets and trust boundaries

- Student documents and extracted text: sensitive; accessible only to the owning authenticated student and tightly scoped administrators.
- Agency and institution records: tenant-scoped through existing workspace authorization and consent checks.
- Payment status and entitlement: untrusted browser/IPN fields must not grant paid access; only server-validated provider transaction data can.
- Provider credentials and OAuth tokens: server-only secrets; never returned by API.
- Published education records and evidence: public retrieval only after human publication gates; research candidates remain private.
- Workers and database queues: trusted server-side processes, with bounded leases/retries and no browser authority.

## V38 controls inspected/added

- Payment sessions use random references, unique transaction/order keys, owner-scoped reads, transaction locks, replay-aware provider-event uniqueness, amount/currency/transaction matching, expiry checks and server-side validation before subscription activation. Browser success returns only report state. IPN is rate limited and stores only a digest of selected references.
- S3 object paths are generated server-side, URL signing is short-lived and authenticated routes check owner identity before issuing URLs. Existing PostgreSQL documents remain private. S3 content is downloaded by the server on completion to validate real size/hash/MIME signature. Object cleanup is queued, including account cascade deletion.
- Scan queue jobs bind to the exact content hash. A fake scanner test proves only scanner `clean` results update the document to clean; failures and absent scanner configuration do not.
- Admin queue, billing and retention views require administrator role. Mutating routes require CSRF. Sensitive responses use private/no-store where applicable.
- Retention periods default disabled and have no deletion worker. OCR revocation erases derived text and its correction revisions.
- Calendar OAuth token helper uses AES-256-GCM and fails closed when the 32-byte environment key is missing/invalid. No OAuth flow or token persistence is live.
- Existing session/CSRF/CORS, student ownership, tenant membership and catalogue publication controls were preserved and remain covered by the V37 suite.

## Findings and required remediation

| Finding | Severity | State / action |
|---|---|---|
| Direct presigned S3 PUT cannot enforce the declared size before bytes reach storage | Medium | Completion rejects mismatched/oversized objects; abandoned uploads must be removed by a private bucket lifecycle rule. Configure a provider upload policy or proxy upload before enabling for public use. |
| No actual S3/R2, ClamAV, email, calendar, payment or AI provider was exercised | High release blocker | Owner configures sandbox/private services and approves controlled verification; keep feature flags disabled until then. |
| No approved legal retention schedule or lawful-contact basis | High release blocker | Legal/owner review must approve classification, durations, legal basis and holds. V38 only stores drafts and performs no deletion. |
| No independent penetration test or production security review | High release blocker | Arrange an authorized external security assessment before launch. No penetration test is claimed. |
| RAG has no approved human-labelled evaluation dataset | Medium release blocker | Create adjudicated data with source snapshot references and run reproducible evaluation; no accuracy score is reported. |
| Payment refund, settlement reconciliation, provider cancellation and renewal charging are not integrated | High commercial blocker | Separate provider implementation and sandbox tests required; no refund or recurring charge is claimed. |
| Calendar adapters are contracts/primitives, not live OAuth/provider integrations | Medium | Select provider, register OAuth app, approve minimal scopes and implement state/callback/revocation/sync lifecycle. |

## Verification limits

Local automated tests exercise synthetic accounts, fake scanners and deterministic signing. They do not establish resistance to a hostile external actor, provider behavior, bucket privacy policy, production secret configuration, or real merchant callback semantics. The SSLCOMMERZ documentation page supplied in the task could not be retrieved by the available browser tool during this run. Independent documentation/account verification is needed before a sandbox transaction.
