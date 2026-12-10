# ProofPath AI V19 — Secure First-Admin Bootstrap

## Implementation

Added `server/src/admin-bootstrap.ts` and the package script `npm run admin:bootstrap:owner`. This is a command-line, owner-controlled operation; it is not an HTTP endpoint and it never creates a password or account.

The command requires:

- `ADMIN_BOOTSTRAP_OWNER_EMAIL` — the exact existing owner account email.
- `ADMIN_BOOTSTRAP_CONFIRM=PROOFPATH-V19-ONE-TIME` — an explicit one-time confirmation.
- `DATABASE_URL` — supplied only through the owner’s secure environment, never in chat or source.

## Transaction safeguards

The command:

1. Starts one transaction.
2. Asserts `current_database()` is exactly `proofpath_ai_v19`.
3. Aborts if any administrator already exists.
4. Locks the exact case-insensitive owner row with `FOR UPDATE` and requires exactly one match.
5. Requires `role='student'` and a non-null `email_verified_at`.
6. Updates only that row to `admin`.
7. Inserts the actual `audit_events` shape with action `admin.bootstrap`.
8. Verifies exactly one administrator exists after promotion.
9. Commits only after all assertions pass; otherwise rolls back.

The static safety test is `server/test/admin-bootstrap.static.test.ts`. The command was not executed in this phase.

## Owner-only execution checklist

- Confirm the account is verified and is the intended owner.
- Confirm the database target in the owner’s secret manager is the staging database.
- Run from a controlled terminal with the two bootstrap variables set for one process only.
- Review the success message and audit event through an authorized, non-secret administrative check.
- Remove the confirmation variable immediately after the one-time run.

If the target account is unverified or an administrator already exists, the command must stop. Do not weaken those guards.
