import Link from 'next/link';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';

export default function ProductNotFound() {
  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader />
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-24 text-center sm:px-6">
        <p className="text-xs uppercase tracking-[0.24em] text-[#57524b]">404 · Not Found</p>
        <h1 className="mt-3 text-3xl font-medium uppercase tracking-tight">
          Product Not Available
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-[#57524b]">
          This silhouette may have been archived or moved. Explore our current collection below.
        </p>
        <Link
          href="/products"
          className="mt-8 inline-flex items-center gap-2 border border-[#111111] bg-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6] transition hover:bg-transparent hover:text-[#111111]"
        >
          Browse All Bags <span aria-hidden="true">→</span>
        </Link>
      </main>
      <StorefrontFooter />
    </div>
  );
}
