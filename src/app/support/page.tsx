import type { Metadata } from 'next';
import Link from 'next/link';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Customer Support',
  description: 'Order help, pre-order dispatch windows, and cancellation guidance for BELONG.',
  alternates: { canonical: '/support' },
  openGraph: {
    title: 'Customer Support',
    description: 'Order help, pre-order dispatch windows, and cancellation guidance for BELONG.',
    url: '/support',
  },
};

export default function SupportPage() {
  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader />
      <main id="main-content" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#f5f0e6]/55">Support</p>
        <h1 className="mt-2 text-3xl font-light tracking-wide">Customer Support</h1>
        <p className="mt-4 text-sm leading-relaxed text-[#f5f0e6]/75">
          Need help with an order, pre-order dispatch window, or cancellation? Review our policy
          summaries below or contact us at{' '}
          <a
            href="mailto:support@belong.example"
            className="underline decoration-[#f5f0e6]/45 underline-offset-4 hover:text-[#f5f0e6]"
          >
            support@belong.example
          </a>{' '}
          with your order number.
        </p>

        <section className="mt-10 grid gap-6 sm:grid-cols-2" aria-label="Support topics">
          <article className="border border-[#f5f0e6]/15 bg-[#121110] p-6">
            <h2 className="text-sm uppercase tracking-[0.16em]">Pre-Order &amp; Split Shipments</h2>
            <p className="mt-3 text-xs leading-relaxed text-[#f5f0e6]/70">
              Carts containing both ready-to-ship items and pre-order items are split into separate
              shipments, with each shipment&apos;s fee and dispatch window disclosed before payment.
              Mixed carts require full online payment at checkout.
            </p>
          </article>

          <article className="border border-[#f5f0e6]/15 bg-[#121110] p-6">
            <h2 className="text-sm uppercase tracking-[0.16em]">Pre-Dispatch Cancellations</h2>
            <p className="mt-3 text-xs leading-relaxed text-[#f5f0e6]/70">
              You may cancel eligible items before shipment dispatch. Cancelling an entire shipment
              refunds the full paid amount including that shipment&apos;s shipping fee. Coupon
              discounts applied to cancelled items cannot be re-claimed or re-used.
            </p>
          </article>
        </section>

        <div className="mt-10 flex flex-wrap gap-4 text-xs uppercase tracking-[0.16em]">
          <Link
            href="/policies/shipping"
            className="border border-[#f5f0e6]/30 px-4 py-2.5 text-[#f5f0e6] hover:border-[#f5f0e6]"
          >
            Shipping &amp; Cancellation Policy
          </Link>
          <Link
            href="/policies/returns"
            className="border border-[#f5f0e6]/30 px-4 py-2.5 text-[#f5f0e6] hover:border-[#f5f0e6]"
          >
            Returns &amp; Refunds Policy
          </Link>
        </div>
      </main>
      <StorefrontFooter />
    </div>
  );
}
