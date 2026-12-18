import Link from 'next/link';

export function StorefrontFooter() {
  return (
    <footer className="border-t border-[#f5f0e6]/15 bg-[#0b0b0b] text-[#f5f0e6]">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-3 sm:px-6">
        <div>
          <p className="text-sm font-medium tracking-[0.22em]">BELONG</p>
          <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#f5f0e6]/70">
            Entry &amp; Core collections. Ready-to-ship essentials and capped pre-order editions.
          </p>
        </div>

        <nav aria-label="Catalogue" className="flex flex-col gap-1 text-xs">
          <p className="mb-1 uppercase tracking-[0.18em] text-[#f5f0e6]/65">Catalogue</p>
          <Link href="/products" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
            All Bags
          </Link>
          <Link
            href="/products?collection=entry"
            className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]"
          >
            Entry Collection
          </Link>
          <Link
            href="/products?collection=core"
            className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]"
          >
            Core Collection
          </Link>
        </nav>

        <nav aria-label="Support and Policies" className="flex flex-col gap-1 text-xs">
          <p className="mb-1 uppercase tracking-[0.18em] text-[#f5f0e6]/65">
            Support &amp; Policies
          </p>
          <Link href="/support" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
            Customer Support
          </Link>
          <Link href="/policies/shipping" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
            Shipping &amp; Cancellations
          </Link>
          <Link href="/policies/returns" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
            Returns &amp; Refunds
          </Link>
          <Link href="/policies/privacy" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
            Privacy Policy
          </Link>
          <Link href="/policies/terms" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
            Terms of Service
          </Link>
        </nav>
      </div>
      <div className="border-t border-[#f5f0e6]/10 px-4 py-4 text-center text-[11px] uppercase tracking-[0.18em] text-[#f5f0e6]/65 sm:px-6">
        © {new Date().getFullYear()} BELONG. Pre-launch storefront preview.
      </div>
    </footer>
  );
}
