import type { Metadata } from 'next';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Shipping & Cancellation Policy',
  description:
    'Ready-stock and pre-order dispatch rules, split-shipment fees, and pre-dispatch refund terms.',
  alternates: { canonical: '/policies/shipping' },
  openGraph: {
    title: 'Shipping & Cancellation Policy',
    description:
      'Ready-stock and pre-order dispatch rules, split-shipment fees, and pre-dispatch refund terms.',
    url: '/policies/shipping',
  },
};

export default function ShippingPolicyPage() {
  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader />
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#f5f0e6]/55">Policy</p>
        <h1 className="mt-2 text-3xl font-light tracking-wide">
          Shipping &amp; Cancellation Policy
        </h1>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#f5f0e6]/80">
          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              1. Ready Stock &amp; Pre-Orders
            </h2>
            <p className="mt-2">
              Ready-to-ship items and capped pre-order batches display their estimated dispatch
              window on the product page and during checkout before payment is confirmed.
            </p>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              2. Split Shipments &amp; Payment Methods
            </h2>
            <p className="mt-2">
              When an order contains both ready stock and pre-order items, it is split into two
              shipments with separate location-based shipping fees disclosed at checkout. Mixed
              carts and pre-order items require full online payment; eligible ready-stock orders
              support Cash on Delivery (COD) with no extra COD handling fee.
            </p>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              3. Pre-Dispatch Cancellations &amp; Refunds
            </h2>
            <p className="mt-2">
              Eligible items may be cancelled before shipment dispatch. If an entire shipment is
              cancelled prior to dispatch, the full amount paid for that shipment—including its
              shipping fee—is refunded. Coupon discounts applied to a cancelled order or item cannot
              be re-claimed or re-used on future orders.
            </p>
          </section>
        </div>
      </main>
      <StorefrontFooter />
    </div>
  );
}
