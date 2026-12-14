# ProofPath AI Policy Drafts

**Status: Draft — Owner Review Required. Not adopted terms or legal advice.**

These drafts describe observed product behavior and identify missing business facts with explicit placeholders. Before publication or commercial use, the owner must confirm the legal entity, applicable jurisdictions, vendor/subprocessor list, data locations, retention periods, contact details, age-assurance process, commercial terms, and actual deployment configuration with qualified counsel. No legal compliance certification is made.

## 1. Privacy Policy — draft

ProofPath processes account and profile details, education preferences, saved opportunities, application plans, workspace membership and tasks, support messages, document metadata and user-requested document processing, and security/audit records to provide and protect the service. The application separates private student records from public catalogue data. Only approved and published catalogue records are presented as public opportunities.

Agency sharing is limited by workspace membership, role, scope, and the existing consent workflow. The code also gates sharing on an `18_plus` classification; this product does not currently provide an independent age-assurance process. Do not rely on this draft to onboard minors or share real student data until that process is approved. Institution workspaces must not be represented as having access to private student planning records unless a separate authorized workflow and consent permit it.

If a cloud AI provider is configured, the user’s prompt and selected context may be sent to that provider. Provider identity, retention settings and processing location depend on the owner’s server-side configuration and must be disclosed before live enablement. Uploaded files are not automatically included in Copilot prompts. The current product also supports local OCR and malware scanning. The actual email, AI, object-storage and calendar providers must be listed before this policy is adopted.

Users can use available account export, document deletion and account-deletion request features. Deletion from application storage may leave limited audit events, provider backups, or infrastructure logs subject to their separate schedules. **Owner must complete:** legal bases, subprocessors, transfer locations, retention periods, rights request process, contact details and effective date.

## 2. Terms of Service — draft

ProofPath provides education discovery, planning, application-organization and information tools. It is not an admissions authority, university, scholarship funder, immigration adviser, or representative of an institution. Information may change. Before paying an application fee, submitting an application, or making travel or education decisions, users must check the linked official source. No admission, scholarship, employment, visa or other outcome is promised.

Users must provide information they are authorized to use, protect account access, respect workspace permissions, and not probe other accounts, private research queues or unpublished candidates. AI output may be incomplete or wrong and must be checked. **Owner must complete:** contracting entity, jurisdiction, dispute process, age minimum, availability/support commitments and effective date.

## 3. Cookie Policy — draft

The application uses necessary authentication/session state and CSRF protections. This draft does not identify analytics or advertising cookies. Before adoption, inspect the exact deployed site, cookie attributes, embedded third-party resources and any analytics configuration; list each purpose, duration and control accurately. No consent banner or non-essential tracking is claimed by this document.

## 4. Data Retention Policy — draft

Application data is retained as needed to provide an active account and its requested workflows, subject to a user deletion request and any approved legal/security retention requirement. Document deletion removes application-linked records and queues external-object deletion where configured. Minimal audit records may remain without an account link. Infrastructure backups, provider logs and email delivery logs may follow separate schedules.

No universal retention period has been verified in this worktree. **Owner must set and publish** periods for inactive accounts, documents, extracted text, support messages, audit records, backups and each configured provider before production use. Do not infer deletion from a hidden or expired record.

## 5. Document Consent Policy — draft

Users should upload only documents they are authorized to store. Documents are private to the owning account; workspace access must follow explicit consent and role checks. A malware scan can be unavailable or delayed; a file must not be treated as clean until the configured scanner confirms it. OCR and extraction identify text or fields and do not authenticate a document, validate an issuer, or prove that a document is genuine. Users must review extracted values and can withdraw consent where the workflow provides that control.

Before launch, confirm supported file types, processors, staff access, encryption, retention, object-storage deletion, incident handling, and the consent required for each document-processing feature.

## 6. Account Deletion Policy — draft

An authenticated user may request account deletion through the available account workflow or support channel. The application should delete or de-identify account-linked data according to approved retention rules, including documents, extracted content, applications and workspace associations where deletion is permitted. Append-only security or decision ledgers, legal holds, and provider backups may require separate treatment and must be explained to the user.

**Owner must approve:** identity verification for deletion requests, processing timeline, backup expiry, workspace-owner transfer/closure, legal exceptions, completion notice and appeal/contact route. Do not promise a deadline until the operational process is tested.

## 7. Student Service Terms — draft

The Student workspace helps organize profile details, published opportunities, comparisons, budgets, applications, documents and preparation tasks. Students remain responsible for accurate input, official submissions and checking current institution and government sources. The current product does not provide a guaranteed counselor, paid document review, application submission, admission result, scholarship award or visa decision.

Optional counselling, document review and application review are previews only. No booking or purchase is available. Do not upload another person’s documents without authority and any required consent.

## 8. Agency Terms — draft

Agency workspaces support local lead, student, counsellor, task and reporting workflows. An agency may access student information only with valid authorization, a documented purpose, the student’s applicable consent, and least-privilege workspace assignment. The agency is responsible for its staff accounts, invitations, lawful collection and prompt access revocation. Workspace membership alone must not be treated as consent to every student field.

Agency commercial plans, seats, white-label services, service levels and production onboarding are not active. **Owner must define** controller/processor roles, security contacts, subprocessor terms, breach notification process, export and deletion responsibilities, price and support terms before customer use.

## 9. Institution Terms — draft

Institution workspaces support local programme presentation, enquiry and admission operations. A listing or workflow does not establish a partnership, accreditation, endorsement, verified institutional identity or live integration. Institutions may access personal applicant information only through an approved, consented workflow with an authorized role. Aggregate reports must apply approved privacy protections and must not expose student identities.

**Owner must define** institution verification, data ownership, retention, staff controls, integrations, service levels, commercial relationship, and privacy responsibilities before onboarding any institution.

## 10. Refund and Cancellation Policy — draft

No paid subscription, add-on service or live checkout is currently offered by this preview. Do not accept payment or promise a refund process based on this draft. Before billing is enabled, the owner must approve and publish cancellation timing, renewal behavior, refunds, failed/duplicate payments, taxes, currency, chargebacks, service interruption and contact procedures. Sandbox tests do not constitute a customer charge or live payment verification.

## 11. Subscription Entitlement Rules — draft

The current Student Free workspace is available locally. Student Plus is a preview; Agency and Institution commercial plans are not active. No price, checkout, purchase or automatic upgrade is available from the commercial preview. Future entitlements must be granted only by server-verified payment/provider events or an audited owner action, never by an unverified browser callback. The owner must approve plan limits, grace periods, cancellation, expiry, refunds and entitlement migration before activation.

## 12. Support and Contact Policy — draft

Users may use the in-product Contact page for account and service questions. Do not send passwords, API keys, identity documents, financial details or document contents through a support message. The current code provides a contact workflow but this review does not verify a staffed support team, response time, escalation coverage or live email delivery. **Owner must provide:** monitored address, operating hours, response targets, escalation and privacy-request channel before launch.

## 13. AI Usage Disclosure — draft

ProofPath can provide AI-assisted explanations when a provider is configured. Local Ollama has been exercised in the development environment; that does not mean cloud AI is live in staging or production. A configured cloud provider may receive a prompt and selected catalogue/workspace context. API keys remain server-side. Responses can be inaccurate, incomplete or outdated; citations must be opened and checked against their official source. AI does not approve catalogue records or make admissions, scholarship, legal or immigration decisions.

The product should disclose the active provider/model, data sent, provider retention settings and opt-out behavior for each deployment before live invocation. No automated catalogue publication is authorized by this feature.

## Adoption gate

Before these drafts are used as public policies, the owner and qualified counsel must reconcile them with the deployed configuration and complete every placeholder above. These drafts do not replace existing application notices and do not silently change user-facing policy routes.
