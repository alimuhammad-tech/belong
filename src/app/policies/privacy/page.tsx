import type { Metadata } from 'next';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'Pre-launch privacy notice for BELONG.',
  alternates: { canonical: '/policies/privacy' },
  openGraph: {
    title: 'Privacy Policy',
    description: 'Pre-launch privacy notice for BELONG.',
    url: '/policies/privacy',
  },
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader />
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#f5f0e6]/55">Policy (Draft)</p>
        <h1 className="mt-2 text-3xl font-light tracking-wide">Privacy Policy</h1>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#f5f0e6]/80">
          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              1. Account &amp; Order Information
            </h2>
            <p className="mt-2">
              BELONG collects only the contact, shipping, and order details required to process
              purchases, notify customers of dispatch updates, and support customer service
              requests. Card and UPI credentials are processed directly by our payment gateway and
              never stored on BELONG servers.
            </p>
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]">
              2. Data Retention &amp; Legal Signoff
            </h2>
            <p className="mt-2">
              Final retention schedules and statutory privacy disclosures will be published upon
              legal signoff prior to live customer transactions.
            </p>
          </section>
        </div>
      </main>
      <StorefrontFooter />
    </div>
  );
}
