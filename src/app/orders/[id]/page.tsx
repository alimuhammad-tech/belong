'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { formatInrFromPaise } from '@/lib/format';
import type { OrderDto } from '@/modules/orders/orders.types';

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? '';

  const [order, setOrder] = useState<OrderDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelMessage, setCancelMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/orders/${orderId}`, { cache: 'no-store' });
        if (res.status === 401) {
          setUnauthenticated(true);
          return;
        }
        const data = (await res.json()) as { order?: OrderDto; error?: { message?: string } };
        if (!res.ok || !data.order) {
          setError(data.error?.message ?? 'Order not found.');
          return;
        }
        setOrder(data.order);
      } catch {
        setError('Unable to load order details.');
      } finally {
        setLoading(false);
      }
    })();
  }, [orderId]);

  const handleCancelAllPreDispatch = async () => {
    if (!order) return;
    const cancellableItems = order.items
      .map((i) => ({ orderItemId: i.id, qty: i.qty - i.cancelledQty }))
      .filter((i) => i.qty > 0);
    if (cancellableItems.length === 0) return;

    setCancelling(true);
    setError(null);
    setCancelMessage(null);
    try {
      const res = await fetch(`/api/v1/orders/${order.id}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          reason: 'Customer requested cancellation before dispatch',
          items: cancellableItems,
        }),
      });
      const data = (await res.json()) as {
        cancellation?: { orderStatus: string; couponDisclosure: string | null };
        error?: { message?: string };
      };
      if (!res.ok) {
        setError(data.error?.message ?? 'Unable to cancel order.');
        return;
      }
      setCancelMessage(
        data.cancellation?.couponDisclosure ??
          'Cancellation submitted. Full pre-dispatch refund applies to eligible paid shipments; coupon discounts cannot be re-claimed.',
      );
      const refreshed = await fetch(`/api/v1/orders/${order.id}`, { cache: 'no-store' });
      if (refreshed.ok) {
        const refreshedData = (await refreshed.json()) as { order?: OrderDto };
        if (refreshedData.order) setOrder(refreshedData.order);
      }
    } catch {
      setError('Network error while cancelling order.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader />

      <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        {loading ? (
          <p className="text-sm text-[#57524b]">Loading order...</p>
        ) : unauthenticated ? (
          <div className="border border-[#111111]/15 bg-[#ebe3d5] p-8 text-center">
            <h1 className="text-xl font-medium uppercase tracking-wide">Sign In Required</h1>
            <p className="mt-2 text-sm text-[#57524b]">Sign in to view your order details.</p>
            <Link
              href={`/login?next=/orders/${orderId}`}
              className="mt-5 inline-block bg-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6]"
            >
              Sign In
            </Link>
          </div>
        ) : error && !order ? (
          <div className="border border-[#b42318]/30 bg-[#b42318]/10 p-6 text-sm text-[#b42318]">
            {error}
          </div>
        ) : order ? (
          <div>
            <div className="border border-[#111111]/15 bg-[#ebe3d5] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#111111] text-lg">
                {order.status === 'cancelled'
                  ? '✕'
                  : order.status === 'pending_payment'
                    ? '!'
                    : order.status === 'exception'
                      ? '!'
                      : '✓'}
              </div>
              <h1 className="mt-4 text-3xl font-medium uppercase tracking-tight">
                {order.status === 'cancelled'
                  ? 'Order Cancelled'
                  : order.status === 'pending_payment'
                    ? 'Payment Pending'
                    : order.status === 'exception'
                      ? 'Order Needs Review'
                      : 'Order Confirmed'}
              </h1>
              <p className="mt-2 text-sm text-[#57524b]">
                {order.status === 'pending_payment'
                  ? 'Online payment has not been captured yet. Your order will confirm automatically once verified.'
                  : order.status === 'exception'
                    ? 'We flagged this order for manual review. Contact support@belong.example with your order ID.'
                    : `Status: ${order.status.replaceAll('_', ' ')}`}
              </p>

              <div className="mt-6 grid gap-4 border-t border-[#111111]/15 pt-5 text-xs sm:grid-cols-3">
                <div>
                  <p className="uppercase tracking-[0.16em] text-[#57524b]">Order ID</p>
                  <p className="mt-1 font-semibold">{order.orderNumber}</p>
                </div>
                <div>
                  <p className="uppercase tracking-[0.16em] text-[#57524b]">Order Date</p>
                  <p className="mt-1 font-semibold">
                    {new Date(order.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <div>
                  <p className="uppercase tracking-[0.16em] text-[#57524b]">Total</p>
                  <p className="mt-1 font-semibold">{formatInrFromPaise(order.totalPaise)}</p>
                </div>
              </div>
            </div>

            {error ? (
              <p
                role="alert"
                className="mt-4 border border-[#b42318]/30 bg-[#b42318]/10 p-3 text-xs text-[#b42318]"
              >
                {error}
              </p>
            ) : null}

            {cancelMessage ? (
              <p className="mt-4 border border-[#1f6f43]/30 bg-[#1f6f43]/10 p-3 text-xs text-[#1f6f43]">
                {cancelMessage}
              </p>
            ) : null}

            <section className="mt-8 border border-[#111111]/15 bg-[#f3ede3] p-6">
              <h2 className="text-xs font-medium uppercase tracking-[0.18em]">Items</h2>
              <ul className="mt-4 divide-y divide-[#111111]/12 text-xs">
                {order.items.map((item) => (
                  <li key={item.id} className="flex justify-between py-3">
                    <div>
                      <p className="font-medium text-[#111111]">{item.title}</p>
                      <p className="text-[#57524b]">
                        SKU: {item.sku} · Qty: {item.qty}
                        {item.cancelledQty > 0 ? ` (${item.cancelledQty} cancelled)` : ''}
                      </p>
                    </div>
                    <p className="font-medium">
                      {formatInrFromPaise(item.unitPricePaise * item.qty)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-6 border border-[#111111]/15 bg-[#f3ede3] p-6">
              <h2 className="text-xs font-medium uppercase tracking-[0.18em]">Shipments</h2>
              <ul className="mt-3 space-y-2 text-xs">
                {order.shipments.map((s) => (
                  <li key={s.id} className="flex justify-between border border-[#111111]/10 p-3">
                    <span>
                      {s.mode === 'preorder' ? 'Pre-order' : 'Ready stock'} ·{' '}
                      {s.status.replaceAll('_', ' ')}
                      {s.courier && s.trackingNumber ? ` (${s.courier}: ${s.trackingNumber})` : ''}
                    </span>
                    <span>{formatInrFromPaise(s.feePaise)}</span>
                  </li>
                ))}
              </ul>
            </section>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
              <Link
                href="/products"
                className="border border-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#111111] hover:bg-[#111111] hover:text-[#f5f0e6]"
              >
                Continue Shopping
              </Link>

              {order.status === 'confirmed' ? (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleCancelAllPreDispatch()}
                  className="border border-[#b42318] px-5 py-3 text-xs uppercase tracking-[0.16em] text-[#b42318] hover:bg-[#b42318] hover:text-white disabled:opacity-50"
                >
                  {cancelling ? 'Cancelling...' : 'Cancel Before Dispatch'}
                </button>
              ) : null}
            </div>
            {order.status === 'confirmed' ? (
              <p className="mt-3 text-right text-[11px] text-[#57524b]">
                Cancelling an entire shipment refunds the full paid amount including shipping.
                Coupon discounts cannot be re-claimed or re-used.
              </p>
            ) : null}
          </div>
        ) : null}
      </main>
      <StorefrontFooter />
    </div>
  );
}
