import type { Metadata } from 'next';
import Link from 'next/link';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'About BELONG',
  description:
    'The design philosophy behind BELONG — thoughtful everyday carry across our Entry and Core collections.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About BELONG',
    description:
      'The design philosophy behind BELONG — thoughtful everyday carry across our Entry and Core collections.',
    url: '/about',
  },
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader />

      <main id="main-content">
        <section className="bg-[#0b0b0b] px-4 py-20 text-[#f5f0e6] sm:px-6">
          <div className="mx-auto max-w-4xl">
            <p className="text-xs uppercase tracking-[0.24em] text-[#b5afa4]">Our Story</p>
            <h1 className="mt-3 text-4xl font-medium uppercase leading-tight tracking-tight sm:text-5xl">
              Designed for Everyday Movement.
            </h1>
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-[#f5f0e6]/80">
              BELONG is an affordable-premium lifestyle brand starting with focused shoulder bags
              and backpacks, engineered for work, commute, and everyday travel across India.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
          <div className="grid gap-10 md:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#57524b]">Entry Collection</p>
              <h2 className="mt-2 text-2xl font-medium uppercase tracking-tight">
                Accessible Essentials
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#57524b]">
                Streamlined, dependable silhouettes built for daily routines without unnecessary
                bulk or visual noise.
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#57524b]">Core Collection</p>
              <h2 className="mt-2 text-2xl font-medium uppercase tracking-tight">
                Refined Utility
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#57524b]">
                Elevated structure, thoughtful compartment architecture, and durable hardware
                designed to hold up across heavy days and short trips.
              </p>
            </div>
          </div>

          <div className="mt-14 border-t border-[#111111]/15 pt-10">
            <div className="flex aspect-[16/7] items-center justify-center border border-[#111111]/15 bg-[#ebe3d5] p-8 text-center text-xs uppercase tracking-[0.2em] text-[#57524b]">
              Brand Atelier &amp; Materials Photography Placeholder
            </div>
          </div>

          <div className="mt-12 flex flex-wrap gap-4">
            <Link
              href="/products"
              className="bg-[#111111] px-6 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6]"
            >
              Explore Catalogue ↗
            </Link>
            <Link
              href="/support"
              className="border border-[#111111] px-6 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-[#111111]"
            >
              Customer Support
            </Link>
          </div>
        </section>
      </main>

      <StorefrontFooter />
    </div>
  );
}
