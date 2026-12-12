# ProofPath AI — Ultimate commercial readiness

## What exists

- Permanent Free Student plan and database-backed subscription records.
- Proposed Premium Student, Agency/Counsellor and Institution/Enterprise plan definitions, without approved prices.
- Server-side response explicitly reports `checkoutEnabled: false` and `paidFeaturesEnabled: false`.
- Transactional business enquiries create CRM leads and activity history; administrator-only lead assignment, pipeline stages, tasks and feedback tools exist.
- Business analytics read actual stored counts and name instrumentation gaps rather than fabricating conversion, retention or revenue.
- Billing tables are foundations for audit/idempotency, not a live payment integration.

## Not ready for sale

- No payment provider adapter, checkout session, signed webhook verification, refund flow or settlement reconciliation.
- No entitlement enforcement for paid plans, renewal/cancellation/expiration automation, invoice delivery or failed-payment recovery.
- No organization membership/role model that establishes tenant isolation. The existing `organizations` catalogue table is not proof of a multi-tenant workspace.
- No agency/institution user ownership or cross-tenant denial test.
- No approved plan prices, terms, refund policy or business eligibility for a payment provider.

Paid checkout remains disabled and no price is represented as approved. The existing commercial tables are unactivated foundations only. The Free tier does not imply that paid features are authorized.

## Owner gates

1. Approve product/pricing/legal terms and a supported provider for the business jurisdiction.
2. Design tenant membership and ownership boundaries, then prove isolation with tests before agency/institution launch.
3. Implement sandbox checkout/webhook/idempotency/reconciliation and server-side entitlements.
4. Review migration `0037` and its effects before any staging deploy; it remains pending on Neon.
5. Instrument actual funnel events before showing conversion, MRR, churn or retention.
