# Incremental implementation backlog
One task/branch at a time. Each task requires acceptance evidence, review session and owner approval. Estimates deferred until foundation spike; no fixed launch promise.

| Task | Deliverable | Depends on | Exit gate |
|---|---|---|---|
| E00 | Repository, pinned compatible toolchain, skeleton, CI, env validation | none | clean build/lint/typecheck/test; no secrets |
| E01 | DB migration and auth spike, roles/MFA | E00 | T01–T02; connection and migration proof |
| E02 | Catalogue/admin products (600–6,000+ scale, cursor pagination, indexed search), `admin.` subdomain routing, and approved storefront | E01 | T03, responsive UI review |
| E03 | Inventory/preorder transactions | E02 | T04–T05 concurrency |
| E04 | Cart, shipping zones, quote, coupons | E03, B05 rate fixtures | T06–T07 |
| E05 | Order/payment/COD workflow | E04, B01 | T08–T10,T12 |
| E06 | Fulfilment, cancellation, refunds | E05, B02 | T11–T12 |
| E07 | Admin operations, notifications, wishlist/reviews | E06 | T13–T15 |
| E08 | Content, SEO, accessibility, performance | E07 | T16 |
| E09 | Staging, security (`admin.` Cloudflare Access/cache-bypass), load, backup/restore | E08 | T17–T18, all regression tests |
| E10 | UAT, legal signoff, production deployment | E09, all launch blockers | owner approval, rollback/monitoring |

E00 does not provision cloud resources. Before each module, refine its schema, API and acceptance tests; update ADRs for approved changes. Use mock shipping rates only in development. Local staging is acceptable for E00–E04; use isolated hosted staging from E05 onward (webhooks, Cloudflare origin rules, Cloud Run). Lock unresolved business rules (B01–B06) and data retention policies before their respective epics (E04–E06) rather than deferring to E10. Production checkout disabled until launch approval.
