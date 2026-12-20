-- E09 / T17: Post-Restore Reconciliation & Constraint Verification
-- Run against an isolated restored PostgreSQL database before signoff.

-- 1. Core row counts for reconciliation against pre-backup snapshot
SELECT 'profiles' AS table_name, count(*) AS row_count FROM profiles
UNION ALL SELECT 'addresses', count(*) FROM addresses
UNION ALL SELECT 'products', count(*) FROM products
UNION ALL SELECT 'variants', count(*) FROM variants
UNION ALL SELECT 'media', count(*) FROM media
UNION ALL SELECT 'inventory', count(*) FROM inventory
UNION ALL SELECT 'stock_movements', count(*) FROM stock_movements
UNION ALL SELECT 'preorder_batches', count(*) FROM preorder_batches
UNION ALL SELECT 'reservations', count(*) FROM reservations
UNION ALL SELECT 'coupons', count(*) FROM coupons
UNION ALL SELECT 'coupon_redemptions', count(*) FROM coupon_redemptions
UNION ALL SELECT 'checkout_quotes', count(*) FROM checkout_quotes
UNION ALL SELECT 'orders', count(*) FROM orders
UNION ALL SELECT 'order_items', count(*) FROM order_items
UNION ALL SELECT 'shipments', count(*) FROM shipments
UNION ALL SELECT 'shipment_items', count(*) FROM shipment_items
UNION ALL SELECT 'payment_attempts', count(*) FROM payment_attempts
UNION ALL SELECT 'payments', count(*) FROM payments
UNION ALL SELECT 'webhook_events', count(*) FROM webhook_events
UNION ALL SELECT 'refunds', count(*) FROM refunds
UNION ALL SELECT 'cod_remittances', count(*) FROM cod_remittances
UNION ALL SELECT 'wishlist_items', count(*) FROM wishlist_items
UNION ALL SELECT 'reviews', count(*) FROM reviews
UNION ALL SELECT 'outbox_jobs', count(*) FROM outbox_jobs
UNION ALL SELECT 'status_history', count(*) FROM status_history
UNION ALL SELECT 'audit_logs', count(*) FROM audit_logs;

-- 2. Financial totals (integer paise) — compare against backup manifest & Razorpay reports
SELECT
  status,
  count(*) AS order_count,
  coalesce(sum(total_paise), 0) AS total_paise
FROM orders
GROUP BY status
ORDER BY status;

SELECT
  status,
  count(*) AS payment_count,
  coalesce(sum(captured_amount_paise), 0) AS captured_amount_paise
FROM payments
GROUP BY status
ORDER BY status;

SELECT
  status,
  count(*) AS refund_count,
  coalesce(sum(amount_paise), 0) AS refund_amount_paise
FROM refunds
GROUP BY status
ORDER BY status;

SELECT
  status,
  count(*) AS remittance_count,
  coalesce(sum(expected_amount_paise), 0) AS expected_paise,
  coalesce(sum(collected_amount_paise), 0) AS collected_paise,
  coalesce(sum(remitted_amount_paise), 0) AS remitted_paise
FROM cod_remittances
GROUP BY status
ORDER BY status;

-- 3. Invariant checks (expect 0 rows for each query)
SELECT variant_id, on_hand, reserved, allocated
FROM inventory
WHERE on_hand < 0
   OR reserved < 0
   OR allocated < 0
   OR (reserved + allocated) > on_hand;

SELECT id, capacity, reserved, allocated
FROM preorder_batches
WHERE capacity < 0 OR reserved < 0 OR allocated < 0 OR (reserved + allocated) > capacity;

-- Refunds (excluding failed) must never exceed captured payment amount
SELECT p.id AS payment_id, p.captured_amount_paise, coalesce(sum(r.amount_paise), 0) AS refunded_paise
FROM payments p
LEFT JOIN refunds r ON r.payment_id = p.id AND r.status <> 'failed'
GROUP BY p.id, p.captured_amount_paise
HAVING coalesce(sum(r.amount_paise), 0) > p.captured_amount_paise;

-- 4. Security posture checks (roles & RLS enabled on public tables)
SELECT rolname FROM pg_roles WHERE rolname = 'belong_runtime';

SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 5. Operational backlog snapshot
SELECT status, count(*) AS outbox_count
FROM outbox_jobs
GROUP BY status
ORDER BY status;
