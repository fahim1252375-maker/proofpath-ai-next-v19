# V38 Payment Lifecycle

## Implemented

The payment module is sandbox-only. `server/src/modules/commercial/sslcommerz-sandbox.ts` pins session creation and transaction validation to SSLCOMMERZ sandbox hosts; credentials are read from environment variables and never returned by readiness APIs.

Checkout creation persists a pending `billing_transactions` row and `payment_checkout_sessions` row before the external session request. Transaction/order references are random, unique and server-generated. The request requires an authenticated student, CSRF token, supported priced BDT plan, an idempotency key, and bounded billing contact fields. Plan data comes from the database; the client cannot choose the amount.

The public IPN endpoint treats callback fields as untrusted. It calls SSLCOMMERZ server-side validation, locks the payment/session rows, and requires matching validation ID, transaction reference, amount, currency, and an unexpired session. Only then can it mark the ledger transaction successful, activate the subscription, and issue an invoice record. A browser return is informational and never grants entitlement. Duplicate validated callbacks are idempotent. Rejected or unavailable validation does not activate an entitlement.

The session expiry script transitions overdue pending sessions and ledger transactions to expired/failed and writes an audit event. `GET /api/commercial/checkout/history` returns the current student's paginated private history. `GET /api/admin/billing` is an admin-only ledger view. Refund execution is not connected to a provider.

## Routes

| Route | Auth / CSRF | Contract |
|---|---|---|
| `POST /api/commercial/checkout` | Student session + CSRF | Request `{planCode,idempotencyKey,customer:{name,address,city,postcode,phone}}`. Returns `201 {checkout:{id,status,provider,environment,gatewayUrl,expiresAt,orderReference}}`; repeats of the same key return `200` with the existing session and no new gateway URL. Returns `503 CHECKOUT_UNAVAILABLE` when sandbox configuration is absent, or `400` when a plan is not priced/available. |
| `POST /api/commercial/checkout/ipn` | Provider callback; no browser session; rate limited | Accepts URL-encoded or JSON `val_id` and `tran_id`. Returns `200 {accepted:true,validated:true}` only after server validation; duplicate is `200 {accepted:true,duplicate:true}`; mismatch is `400`; unknown transaction is `404`; provider validation outage is `503`. Callback `status` values from the browser are ignored. |
| `GET /api/commercial/checkout/return/{success,fail,cancel}` | Public informational return | Returns `202` with `confirmed` and stored payment status. It never changes payment state. |
| `GET /api/commercial/checkout/:id` | Student session; owner scoped | Private checkout state; other users receive `404`. `Cache-Control: private, no-store`. |
| `GET /api/commercial/checkout/history` | Student session; owner scoped | Cursor pagination using `limit`, `before`, and `beforeId`. Returns transactions/invoice status only for the session owner. |
| `GET /api/admin/billing` | Administrator | Read-only transaction, checkout, invoice status and aggregates. No credentials or raw provider payloads. |

## State and database

`payment_checkout_sessions.status` supports `pending`, `processing`, `validated`, `failed`, `cancelled`, `expired`, and `refunded`. `billing_transactions.status` retains its existing constrained ledger values. Callback payload persistence is limited to a SHA-256 of transaction and validation references; no raw callback body or card data is stored. Unique provider event and validation identifiers prevent replay from creating a second paid transition.

Migration `0058_payment_checkout_lifecycle.sql` adds checkout sessions, provider event records, invoices, and payment audit events. No raw card data is accepted or stored.

## Activation status and owner actions

Current plans are unpriced/proposed, so checkout remains disabled. No sandbox merchant credentials or verified merchant configuration were present, and no network provider request was made. The SSLCOMMERZ documentation URL supplied in the V38 request could not be retrieved by the available documentation browser during this task; the adapter's sandbox URLs and server validation path have not been independently verified against a live merchant account.

Before a sandbox end-to-end test, the owner must approve a test transaction and provide sandbox store ID/password through the deployment secret manager, approve plan prices/currency, set an HTTPS `PUBLIC_API_BASE_URL`, and confirm the callback is reachable. Keep `SSLCOMMERZ_SANDBOX_ENABLED=true`; never provide live credentials to this adapter. Before any live commerce launch, implement a separately reviewed live-provider module, obtain merchant approval and explicitly authorize a live transaction. V38 does not enable live checkout.

Reconciliation against provider settlement reports, refund API lifecycle, cancellation confirmation from the provider, and renewal charging remain launch blockers.
