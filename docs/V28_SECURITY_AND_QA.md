# ProofPath AI V28 security and quality report

**Verification:** 12 December 2026 (Asia/Dhaka)
**Environment:** local source checkout, synthetic accounts and disposable local PostgreSQL only.

## Security checks

- Existing authentication uses HTTP-only session cookies, CSRF checks for writes, and server-side `requireAdmin` authorization on protected administrator APIs.
- The synthetic Student browser session could not open `/app/admin/research-review`; the Administrator session opened protected admin routes. Browser results include `studentAdminRouteDenied=true` and `studentAdminApiDenied=true`.
- V28 `GET /api/admin/integrations/readiness` returns 401 without a session, 403 to a student, and 200 to an administrator. The admin analytics page displays only those coarse configuration statuses. The integration test configured synthetic sentinel credentials and confirmed their values are absent from the response. The endpoint performs no provider requests and makes no delivery/search claims.
- Student-facing catalogue and MCP source paths are restricted to published records. The 71-item review batch remained private and review-required; no decision, import or publication was made.
- Browser checks used randomized `proofpath.invalid` accounts and did not upload or process real student documents. Test accounts were removed after the run.

## Automated and browser verification

| Check | Result |
| --- | --- |
| Client TypeScript | PASS |
| Server TypeScript | PASS |
| Production client/server build | PASS; Vite reports an existing 742.28 kB Three.js module chunk advisory, dynamically imported separately |
| Server test suite | 45 files, 200 tests PASS |
| Fresh migration rehearsal | 37 migrations applied to a new disposable local DB; second run left all 37 in the ledger |
| Browser routes | 281 checks PASS; 134 public, 101 student, 46 administrator checks |
| Responsive route set | 35 routes checked at 360, 390, 768, 1024, 1280 and 1440 px; remaining route checks at 390 and 1440 px |
| Accessibility | 22 axe routes; zero reported violations for the tested WCAG 2 A, 2 AA and 2.1 AA rule sets |
| Public/staging health | Render `/api/health/readiness` timed out after 12 seconds; staging health and deployed behavior remain unverified |

Responsive six-width routes include public home, catalogues, key product and trust pages; student dashboard, university/programme explorer, compare, Pathfinder, discovery, applications, documents, Copilot and settings; and admin dashboard, catalogue operations/review, research review, commercial and analytics.

Screenshots and machine-readable route/accessibility details are in `artifacts/v28-release/browser-v2/` within the handoff ZIP. The Administrator integration panel was also opened directly at 390 and 1440 px; it showed only configuration status, made no provider request and sent no email.

## Coverage limits

- The connected public catalogue tables had zero records at the read-only inspection, so populated search/filter sorting, pagination and university-programme relationship behavior could not be proven against live records.
- This local axe run is a route-level automated scan, not a full WCAG 2.2 AA audit or assistive-technology evaluation.
- No authenticated staging/browser session, live AI invocation, Resend delivery, Tavily search, payment, external MCP client or Render deployment was tested.
- Agency/institution tenant isolation, paid entitlement enforcement, payment webhooks and recurring billing are not implemented and must not be represented as commercially ready.
- No load test, real-user study, provider bill reconciliation or penetration test was performed.

## Evidence files

- `artifacts/v28-release/browser-v2/browser-audit.json`
- `artifacts/v28-release/browser-v2/public-_-390.png`
- `artifacts/v28-release/browser-v2/student-_app_pathfinder-390.png`
- `artifacts/v28-release/browser-v2/student-_app_discover-universities-390.png`
- `artifacts/v28-release/browser-v2/admin-_app_admin_research-review-390.png`
- `artifacts/v28-release/browser-v2/admin-analytics-390.png`
- `artifacts/v28-release/browser-v2/admin-analytics-1440.png`

The full 10-image screenshot set is included in the V28 handoff package. Local synthetic tests do not constitute production or staging approval.
