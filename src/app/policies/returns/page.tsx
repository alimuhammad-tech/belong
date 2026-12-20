import type { Metadata } from 'next';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Returns & Refunds Policy',
  description:
    'BELONG 7-day return and replacement policy, defect claims, conditions, and refund timelines.',
  alternates: { canonical: '/policies/returns' },
  openGraph: {
    title: 'Returns & Refunds Policy',
    description:
      'BELONG 7-day return and replacement policy, defect claims, conditions, and refund timelines.',
    url: '/policies/returns',
  },
};

export default function ReturnsPolicyPage() {
  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader />
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#f5f0e6]/60">Policy</p>
        <h1 className="mt-2 text-3xl font-light tracking-wide">Returns &amp; Refunds Policy</h1>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#f5f0e6]/80">
          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              1. 7-Day Return &amp; Replacement Window
            </h2>
            <p className="mt-2">
              You may request a return or replacement within <strong>7 days</strong> from the date
              of delivery.
            </p>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              2. Damaged, Defective, or Wrong Item
            </h2>
            <p className="mt-2">
              If a damaged, defective, or incorrect item is delivered, we offer a free replacement
              or full refund. Please share a short unboxing video or clear photos within{' '}
              <strong>48 hours of delivery</strong> so we can resolve it promptly.
            </p>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              3. Change of Mind / Preference
            </h2>
            <p className="mt-2">
              For change-of-mind requests within 7 days, we offer an exchange, store credit, or a
              return with customer-paid reverse shipping.
            </p>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              4. Return Conditions &amp; Non-Returnable Items
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[#f5f0e6]/75">
              <li>
                Items must be <strong>unused</strong>, with all tags intact, and returned in the
                original dust bag and packaging.
              </li>
              <li>
                Clearance / final-sale items, custom or monogrammed pieces, and items showing signs
                of use are non-returnable.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              5. Pre-Dispatch Cancellations &amp; Refund Timeline
            </h2>
            <p className="mt-2">
              Cancelling an entire shipment before dispatch refunds the full paid amount including
              its shipping fee. Coupon discounts cannot be re-claimed or re-used.
            </p>
            <p className="mt-2">
              Approved post-delivery refunds are processed within <strong>5–7 business days</strong>{' '}
              back to the original payment method after quality check.
            </p>
          </section>
        </div>
      </main>
      <StorefrontFooter />
    </div>
  );
}
