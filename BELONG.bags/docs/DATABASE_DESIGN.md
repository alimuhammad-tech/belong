# Database design | logical schema proposal
PostgreSQL; UUID primary keys unless noted; timestamptz UTC; INR integer paise bigint with bounded nonnegative values; quantities integer. Foreign keys indexed; restrictive deletion for financial history. Exact Prisma schema/migrations must be reviewed before implementation.

| Table | Key fields / constraints |
|---|---|
| profiles | id linked to auth user, role, created_at; role not user-editable |
| addresses | id, user_id, address fields, PIN; ownership |
| products | id, slug unique, title, description, status |
| variants | id, product_id, sku unique, price_paise, mrp_paise, attributes JSONB |
| collections / product_collections | collection slug unique; composite membership key |
| media | product_id, object_key, alt_text, sort_order |
| inventory | variant_id PK, on_hand, reserved, allocated; check nonnegative and reserved+allocated ≤ on_hand |
| stock_movements | variant_id, delta, reason, actor, reference, timestamp |
| preorder_batches | variant_id, capacity, reserved, allocated, dispatch_date; reserved+allocated ≤ capacity |
| carts / cart_items | user or guest token owner; variant, fulfilment mode, batch, qty; unique item identity |
| reservations | order_id, variant_id, batch_id nullable, qty, expires_at, state |
| orders | user_id, order_number unique, currency, totals, address_snapshot, status, idempotency_key; unique user/key |
| order_items | order_id, variant_id, sku/title/price/tax/discount snapshots, qty, cancelled_qty |
| shipments | order_id, mode, fee_paise, status, courier, tracking, dispatch estimate |
| shipment_items | shipment_id, order_item_id, qty; unique pair |
| shipping_zones / shipping_rates | zone, PIN mapping, effective dates, fee, optional weight bands |
| payment_attempts | order_id, provider_order_id unique, amount, status |
| payments | attempt_id, provider_payment_id unique, captured_amount, status |
| webhook_events | provider, event_id unique per provider, payload hash, processing state |
| refunds | payment_id, amount, provider_refund_id unique, idempotency_key unique, status |
| coupons / redemptions | code unique, limits, validity, order/user, reserved/confirmed state |
| wishlist_items / reviews | user/variant unique; review order_item reference and moderation |
| cod_remittances | shipment/order reference, collected amount, remitted amount, status |
| status_history / audit_logs | entity, actor, transition, reason, timestamp; append-only application policy |
| outbox_jobs | type, dedupe_key unique, payload, attempts, next_run, lease_until, status |

## Transactions and concurrency
Reserve stock using conditional UPDATE or row locks in deterministic SKU order; check availability = on_hand-reserved-allocated. Reserve preorder capacity separately. Create pending order, snapshots, reservations and coupon holds in one transaction. Capture confirmation moves reserved to allocated; dispatch reduces allocated and on_hand together; cancellation releases eligible allocations. Expiry checks provider state; late captured payment must reallocate safely or enter refund/manual exception workflow. No external network calls inside DB transactions. Cross-row shipment quantity and refund sums enforced in locked service transactions; test races. Use unique constraints and retry bounded serialization/deadlock errors.

## State machines (proposed)
Order: pending_payment → confirmed → partially_fulfilled → fulfilled; cancelled if all unshipped items cancelled; partial cancellation represented by item quantities; exception state for reconciliation. Payment attempt: created → pending → captured/failed/expired; captured → partially_refunded → refunded (derive from successful refunds). Late capture handled even after local expiry. Shipment: awaiting_stock → ready → packed → dispatched → delivered; pre-dispatch cancellation allowed; failed_delivery/returned_to_origin tracked separately from customer returns. COD: pending_collection → collected → remitted or discrepancy. Refund: requested → submitted → succeeded/failed; retry with same logical key. State transitions validated server-side, recorded with actor and timestamp. Order aggregate derived from items/shipments; never equate payment and fulfilment status.

## Migration policy
Version migrations in Git; no destructive reset in production; test on isolated DB; expand/contract for breaking changes; backup and restore drill before risky migration. Verify auth schema and backup coverage separately. Retention/deletion policy pending legal review.
