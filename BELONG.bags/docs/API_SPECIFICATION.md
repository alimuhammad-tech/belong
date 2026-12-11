# API contracts | V1 draft
JSON REST under /api/v1; auth via verified server session, admin role + MFA; webhook uses raw-body signature. IDs UUID, amounts integer paise, timestamps ISO UTC. Error envelope {error:{code,message,requestId,fieldErrors?}}; never expose stack traces. 400 malformed, 401 unauthenticated, 403 forbidden, 404 missing/not owned, 409 conflict/stale quote, 422 invalid business rule, 429 rate limit, 503 temporary failure. Paginate lists with cursor and bounded limit.

| Method/path | Access | Request → response |
|---|---|---|
| GET /products | Public | filters,cursor → published items,nextCursor |
| GET /products/:slug | Public | slug → product,variants,availability |
| GET /cart | Guest/customer | session → items,estimated totals |
| POST /cart/items | Guest/customer | variantId,qty,mode,batchId? → cart |
| PATCH /cart/items/:id | Owner | qty → cart |
| DELETE /cart/items/:id | Owner | id → cart |
| POST /checkout/quote | Verified | addressId,couponCode? → quoteId,expiry,shipments,totals |
| POST /checkout/orders | Verified | quoteId,paymentMethod; Idempotency-Key → orderId,payment initiation or COD confirmation |
| POST /payments/verify | Verified owner | orderId,provider IDs,signature → verified/pending status |
| POST /api/webhooks/razorpay | Signed provider | raw body → durable receipt acknowledgement |
| GET /orders | Verified | cursor → own orders |
| GET /orders/:id | Owner | id → order,shipments,payment summary |
| POST /orders/:id/cancel | Owner | items[{id,qty}],reason; Idempotency-Key → cancellation/refund status |
| GET/POST /wishlist | Verified | variantId for POST → wishlist |
| DELETE /wishlist/:id | Owner | id → success |
| POST /reviews | Verified | orderItemId,rating,body → moderation status |
| POST /admin/products | Admin | validated product/variants → product |
| PATCH /admin/products/:id | Admin | allowed fields → product |
| POST /admin/inventory/adjustments | Admin | variantId,delta,reason,key → stock |
| POST /admin/shipments/:id/transition | Admin | targetStatus,tracking?,reason → shipment |
| POST /admin/refunds | Admin | orderId,eligible items,reason,key → refund |
| GET /admin/orders | Admin | filters,cursor → orders |
| GET /health/live | Public | minimal process status |
| GET /health/ready | Public | minimal bounded DB readiness status |

Auth endpoints follow Supabase supported SDK. Remaining admin CRUD (shipping, coupons, content, reviews, reports, COD) requires task-level contracts before coding. Quote is server-persisted or integrity-protected, bound to user/cart/address and expiry; revalidate stock and totals at order creation. If stale, return 409 with new quote, never silently charge more. Idempotency key bound to actor and request hash; conflicting reuse rejected. Webhook durable receipt before acknowledgement, retry processing and reconcile provider status. No client-provided role, price or refund amount trusted. Generate OpenAPI and contract tests during foundation/feature tasks; this table is not a complete OpenAPI spec.
