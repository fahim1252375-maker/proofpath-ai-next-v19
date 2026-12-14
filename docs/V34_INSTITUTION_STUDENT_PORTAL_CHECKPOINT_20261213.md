# Institution Student Portal Checkpoint — 2026-12-13

## Implemented locally

- Student members of active institution workspaces can view only programme records currently accepting enquiries. Workspace-entered programme facts remain labelled unverified and private to the workspace.
- An enquiry requires an explicit consent value, a selected accepting programme, a Student account, and an `18_plus` age classification. Name and email come from the authenticated account/profile; request bodies cannot override contact identity.
- Enquiries are private, transactionally inserted, workspace audited, marked `requested_contact`, and source-labelled `student_portal`. No email, notification, external application submission, or catalogue publication occurs.
- A partial unique index makes repeated submissions idempotent while an enquiry remains active for that student and programme. A withdrawn or closed enquiry permits a later new request.
- A student can see their own enquiry message and status, plus an internal admissions stage if institution staff create one. The student response excludes contact email and staff decision notes. Staff routes retain their existing least-privilege separation.
- The account export includes a student’s own portal enquiries without institution staff notes. Account deletion redacts the portal enquiry’s name, email, message and contact permission in the same transaction, severs the account link, and writes a non-identifying workspace audit event while retaining the workspace status record.
- Institution students no longer trigger the agency-only personal-sharing endpoints or receive the agency consent panel.

## Verification

- Migration 0049 applied only to the disposable local PostgreSQL 17.6 database.
- `server/test/institution-operations.integration.test.ts`: 2 tests passed, covering age classification, explicit consent, input identity forgery rejection, idempotency, private admissions-note exclusion, account export/deletion redaction, event audit, tenant access, and unchanged public catalogue counts.
- Authenticated owner and Student browser flow passed in `artifacts/v34/browser-institution-student-enquiry-20261213-b/`: 9 checks, both roles, repeated submissions, internal-stage status, hidden staff notes, zero tagged Axe violations, no browser errors, cleanup confirmed, and zero horizontal overflow at 360, 390, 768, 1024, 1280, and 1440 px.

## Still incomplete

- This is an enquiry and internal status view. It does not submit an official university application, verify institutional identity or programme facts, collect application documents/fees, or deliver a message. No actual institution data was added.
- Data retention, institution onboarding/verification, external messaging, and staging validation require separate decisions or infrastructure.
