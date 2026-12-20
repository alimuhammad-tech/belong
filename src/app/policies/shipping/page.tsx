import type { Metadata } from 'next';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Shipping & Cancellation Policy',
  description:
    'Metro and Pan-India shipping rates, delivery timelines, Cash on Delivery rules, and pre-dispatch refund terms.',
  alternates: { canonical: '/policies/shipping' },
  openGraph: {
    title: 'Shipping & Cancellation Policy',
    description:
      'Metro and Pan-India shipping rates, delivery timelines, Cash on Delivery rules, and pre-dispatch refund terms.',
    url: '/policies/shipping',
  },
};

export default function ShippingPolicyPage() {
  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader />
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#f5f0e6]/60">Policy</p>
        <h1 className="mt-2 text-3xl font-light tracking-wide">
          Shipping &amp; Cancellation Policy
        </h1>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#f5f0e6]/80">
          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              1. Shipping Rates &amp; Delivery Timelines
            </h2>
            <p className="mt-2">
              Shipping fees are calculated automatically by delivery PIN code at checkout: ₹49 for
              major Indian metro PIN codes and up to ₹99 for serviceable Rest of India PIN codes.
              Unserviceable PIN codes are flagged before payment.
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[#f5f0e6]/75">
              <li>
                <strong>Ready stock:</strong> Dispatched within 1–2 business days; estimated
                delivery in 3–5 business days (Metros) and 5–7 business days (Rest of India).
              </li>
              <li>
                <strong>Pre-orders:</strong> Capped batches clearly disclose their estimated
                dispatch window on the product page and during checkout before payment is confirmed.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              2. Split Shipments &amp; Payment Methods
            </h2>
            <p className="mt-2">
              When an order contains both ready stock and pre-order items, it is split into two
              shipments with separate location-based shipping fees disclosed at checkout. Mixed
              carts and pre-order items require full online payment.
            </p>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              3. Cash on Delivery (COD) Eligibility
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[#f5f0e6]/75">
              <li>
                Available on COD-serviceable PIN codes for eligible ready-stock orders between ₹499
                and ₹5,000. Orders above ₹5,000 must be prepaid online.
              </li>
              <li>COD carries ₹0 extra handling fee.</li>
              <li>
                First-time COD orders may require quick manual WhatsApp or phone confirmation before
                dispatch.
              </li>
              <li>
                COD may be temporarily disabled for an account or PIN following repeated
                return-to-origin (RTO) failures.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              4. Pre-Dispatch Cancellations &amp; Refunds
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
