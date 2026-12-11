# Verification plan
Vitest unit/integration, isolated PostgreSQL, Playwright E2E, k6 staging load, axe/Lighthouse, dependency and secret scans. Test mode payments; synthetic data only. CI: frozen lockfile install, lint, typecheck, unit, integration, build, E2E as applicable. Record commit, environment, command, result and evidence. Never treat skipped tests as passed.

| Test | Scenario / expected outcome |
|---|---|
| T01 | Unverified checkout rejected; verified user succeeds; reset and session expiry tested. |
| T02 | Customer cannot read another order or admin API; owner without MFA rejected. |
| T03 | Draft product hidden; duplicate SKU rejected; historical order unchanged after price edit. |
| T04 | Two buyers race for last unit; only one allocation succeeds; expiry releases once. |
| T05 | Preorder capacity race; COD preorder rejected; mixed rule tested after B01 approval. |
| T06 | Tampered price, coupon, stale quote and unserviceable PIN rejected/requoted. |
| T07 | Ready + preorder creates two shipments and two disclosed fees; independent tracking. |
| T08 | Invalid signature, wrong amount/currency, uncaptured payment rejected. |
| T09 | Duplicate/out-of-order webhooks and concurrent verify cause one financial effect. |
| T10 | Late capture after expiry safely reallocates or refunds/flags exception. |
| T11 | Cancel vs dispatch race; partial refund bounded; repeated refund request safe. |
| T12 | COD collection/remittance discrepancy visible; no extra COD fee. |
| T13 | Email outage does not lose order; durable retry; failed job visible. |
| T14 | Coupon redemption race, wishlist ownership, review eligibility/moderation. |
| T15 | Admin CRUD and audit trail; media upload validation; report access. |
| T16 | Mobile/desktop browser journeys, accessibility and performance targets. |
| T17 | Restore encrypted backup to isolated DB; reconcile payment/order counts; measure RPO/RTO. |
| T18 | Deploy/rollback rehearsal, health alert, secret scan, security review and load test. |

Release gate: all applicable critical tests pass, no unresolved high/critical security findings, owner UAT, legal/business blockers closed, recovery and rollback demonstrated. No tests have been executed yet.
