# Commercial and payment readiness

**As of 12 December 2026.** Migration `0037_commercial_crm_pilot_foundations.sql` adds non-operational plan/subscription/payment schemas, a permanent Free Student default, admin-only CRM foundations, private pilot feedback storage and factual admin metrics. No pricing, paid entitlement, payment provider, agency workspace, institutional integration or revenue capability is represented as live.

## Current code status

- User roles in the current authentication schema are `student` and `admin`; no tenant/agency role is implemented.
- Migration 0037 adds four plan configuration rows: Free Student is permanent and available; Premium Student, Agency/Counsellor and Institution/Enterprise are proposed. All prices remain null. New and existing accounts receive the permanent Free Student row.
- Subscription lifecycle columns and event-history storage exist, but there is no paid-plan transition or entitlement-granting workflow. Paid entitlements are not enabled.
- A billing transaction ledger schema exists for future idempotent provider events; no checkout, invoice generation, provider webhook, renewal processor, refund workflow or live payment endpoint exists.
- Server-side paid-feature entitlement guards are not implemented because no paid plan is approved. The Free plan remains available without payment.
- There is no checkout in the student workspace. The `/refunds` route says checkout is not active and requires owner/legal approval before a live refund policy is offered.
- The AI provider quota is a safety limit for ProofPath requests, not a commercial subscription or account-wide billing meter.
- A consented public partner/student enquiry writes to the existing private contact inbox and an admin-only CRM pipeline. Admins can filter/update stages, add internal notes and create/complete follow-up tasks; messages are never sent automatically.
- Pilot feedback is attached to an authenticated account and is admin-only. It is a product feedback tool, not proof a pilot is underway or a testimonial has been approved.
- Admin analytics are database-backed counts with an explicit list of uninstrumented metrics; no revenue, retention or engagement figures are invented.
- No prices or revenue metrics are hardcoded or fabricated.

## Bangladesh payment provider research

This is preliminary integration research, not a legal or merchant suitability decision.

| Provider | Verified evidence | Implementation assessment |
| --- | --- | --- |
| SSLCOMMERZ | Its current public Basic price is BDT 25,500 one-time (non-refundable), with 2.5% per successful transaction and 3.5% for AMEX. Its official integration guide describes hosted session creation, IPN and mandatory server-side transaction validation. It advertises international payments; non-BDT transactions are converted to BDT in the integration documentation. Its FAQ describes merchant-panel refunds and a 5–7 working-day customer refund period. | Best first Bangladesh-origin technical candidate for local BDT and cross-border card acceptance, conditional on current merchant approval, written fees/settlement terms and account-specific international-channel access. Automatic recurring billing was not verified; do not promise subscription renewals through it without written provider confirmation. No account, credentials or integration exist here. |
| bKash | Bangladesh Bank lists bKash among MFS providers and bKash publishes payment terms, but the official public material reviewed here did not verify this account’s merchant API access, fees, recurring support, webhook contract or settlement schedule. | Do not integrate from third-party SDK examples. Request current merchant/developer materials and written terms from bKash. It may also be available to customers through an approved aggregator channel, subject to the selected merchant agreement. |
| Nagad | Bangladesh Bank lists Nagad as an MFS provider with interim approval. No current official public merchant API, recurring-payment contract, fee schedule or settlement terms were verified. | Keep direct integration blocked until an official integration pack and merchant approval are provided. An aggregator channel is a separate option to verify contractually. |
| Stripe | Stripe’s current global availability list does not include Bangladesh. Stripe says opening an account in another supported country requires a legal entity, tax ID, physical location, phone and bank account there. | Not a direct option for a Bangladesh-registered business on the evidence reviewed. Do not treat incorporation or a foreign account as a workaround; only evaluate Stripe if the owner already has a legitimately eligible business entity and confirms product-specific terms. |

### Provider recommendation and unverified terms

For a Bangladesh-origin pilot, evaluate SSLCOMMERZ first for one-time hosted payments because its official material documents BDT checkout, international payments, server-validated IPN, a public fee schedule and a refund workflow. The published setup and per-transaction fees are material costs; confirm the current contract, tax treatment, settlement schedule, supported international card channels, chargeback exposure, refund API access and whether recurring billing is supported before selecting it. The public docs reviewed do not establish a recurring subscription contract. For global SaaS billing, first establish the company’s actual eligible jurisdiction and compare the providers available there. No processor is selected or activated by this project.

For any eventual payment flow, the server must create orders, validate amount/currency and provider transaction status, authenticate provider callbacks, enforce idempotency, and keep entitlement changes inside a database transaction. Browser redirect success alone must never activate a plan. Subscription renewals, cancellation, grace periods, refunds, failed payments, receipts, and reconciliation need a provider-specific design after merchant selection.

The migration does not start checkout or accept webhook requests. Transaction records can be written only after a provider, signing scheme and owner approval are selected. A CRM inquiry can be staged locally or submitted by a visitor; follow-up remains manual.

## Owner gates

Before paid features or checkout are enabled, the owner must approve the plan names and entitlements, pricing/currency/tax/refund terms, merchant provider and agreement, application data processing, and credentials entered only through Render's secret manager. An owner/legal review is needed for the commercial and refund policy. Until then, all paid capabilities stay disabled and the UI must not imply a purchasable plan.

## Sources

- [SSLCOMMERZ official developer integration docs](https://developer.sslcommerz.com/doc/v4/) — hosted checkout, IPN and transaction validation.
- [SSLCOMMERZ official pricing](https://sslcommerz.com/pricing/) — current public Basic setup and transaction fees; verify the merchant quote before relying on it.
- [SSLCOMMERZ official integration overview](https://sslcommerz.com/integration-document/) — international payments and currency handling.
- [SSLCOMMERZ official refunds and settlement FAQ](https://sslcommerz.com/faq/) — merchant-panel refunds, settlement reporting and stated refund timing.
- [Bangladesh Bank: Payment Systems, authorized PSO/PSP and MFS listings](https://www.bb.org.bd/en/index.php/financialactivity/paysystems) — current regulator page inspected 12 December 2026.
- [bKash Payment Gateway terms](https://www.bkash.com/en/page/tokenized_checkout) — merchant/customer tokenized-checkout terms; does not itself establish access to API credentials.
- [Stripe global availability](https://stripe.com/global) — country eligibility list.
- [Stripe requirements for an account in another country](https://support.stripe.com/questions/requirements-to-open-a-stripe-account-in-another-country?locale=en-US) — legal entity, tax and local operational requirements.
- [Bangladesh Bank Payment System Operator guidance](https://www.bb.org.bd/aboutus/draftguinotification/guideline/PSO_Regulation.pdf) — regulatory guidance reviewed for context; legal applicability requires owner counsel.
