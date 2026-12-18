import type { Metadata } from 'next';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Pre-launch terms of service for BELONG.',
  alternates: { canonical: '/policies/terms' },
  openGraph: {
    title: 'Terms of Service',
    description: 'Pre-launch terms of service for BELONG.',
    url: '/policies/terms',
  },
};

export default function TermsPolicyPage() {
  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader />
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#f5f0e6]/55">Policy (Draft)</p>
        <h1 className="mt-2 text-3xl font-light tracking-wide">Terms of Service</h1>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#f5f0e6]/80">
          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              1. Storefront &amp; Pricing Authority
            </h2>
            <p className="mt-2">
              All product prices, taxes, shipping fees, and promotional coupon eligibility are
              calculated and verified server-side at checkout. Orders are confirmed only after
              payment verification (or COD confirmation where eligible).
            </p>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              2. Pre-Launch Notice
            </h2>
            <p className="mt-2">
              Complete commercial, GST invoicing, and governing-law terms are pending legal signoff
              prior to live launch.
            </p>
          </section>
        </div>
      </main>
      <StorefrontFooter />
    </div>
  );
}
