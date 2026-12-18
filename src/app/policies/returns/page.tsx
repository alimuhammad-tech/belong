import type { Metadata } from 'next';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Returns & Refunds Policy',
  description: 'Pre-launch draft of BELONG returns, replacements, and refund timelines.',
  alternates: { canonical: '/policies/returns' },
  openGraph: {
    title: 'Returns & Refunds Policy',
    description: 'Pre-launch draft of BELONG returns, replacements, and refund timelines.',
    url: '/policies/returns',
  },
};

export default function ReturnsPolicyPage() {
  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader />
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#f5f0e6]/55">Policy (Draft)</p>
        <h1 className="mt-2 text-3xl font-light tracking-wide">Returns &amp; Refunds Policy</h1>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#f5f0e6]/80">
          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              1. Pre-Dispatch Refunds
            </h2>
            <p className="mt-2">
              Full refunds (including shipment shipping fees when an entire shipment is cancelled)
              are issued back to the original online payment method when cancelled prior to
              dispatch. Coupon discounts cannot be re-claimed or re-used.
            </p>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              2. Post-Delivery Returns &amp; Replacements
            </h2>
            <p className="mt-2">
              Final post-delivery return windows, condition requirements, and replacement
              eligibility terms are pending final owner and legal signoff prior to live launch.
            </p>
          </section>
        </div>
      </main>
      <StorefrontFooter />
    </div>
  );
}
