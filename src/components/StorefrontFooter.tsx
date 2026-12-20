import Image from 'next/image';
import Link from 'next/link';

export function StorefrontFooter() {
  return (
    <footer className="border-t border-[#f5f0e6]/15 bg-[#0b0b0b] text-[#f5f0e6]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col justify-between gap-8 border-b border-[#f5f0e6]/12 pb-10 md:flex-row md:items-end">
          <div>
            <Link href="/" aria-label="BELONG Home" className="inline-block">
              <Image
                src="/images/logo/belong-logo.png"
                alt="BELONG"
                width={1495}
                height={241}
                className="h-5 w-auto"
              />
            </Link>
            <p className="mt-3 max-w-sm text-xs leading-relaxed text-[#f5f0e6]/70">
              Thoughtfully crafted everyday carry — Entry essentials and Core silhouettes designed
              for modern movement across India.
            </p>
          </div>

          <div className="max-w-sm">
            <div className="flex items-center gap-2.5">
              <p className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]/85">
                Stay in the loop
              </p>
              <span className="border border-[#f5f0e6]/25 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em] text-[#f5f0e6]/75">
                Coming Soon
              </span>
            </div>
            <p className="mt-2 text-xs text-[#f5f0e6]/65">
              Newsletter sign-up for collection drops and pre-order openings is coming soon.
            </p>
          </div>
        </div>

        <div className="mt-10 grid gap-8 sm:grid-cols-3">
          <nav aria-label="Shop" className="flex flex-col gap-1.5 text-xs">
            <p className="mb-1.5 uppercase tracking-[0.18em] text-[#f5f0e6]/65">Shop</p>
            <Link href="/products" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
              All Products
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
            <Link href="/wishlist" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
              Wishlist
            </Link>
          </nav>

          <nav aria-label="Support" className="flex flex-col gap-1.5 text-xs">
            <p className="mb-1.5 uppercase tracking-[0.18em] text-[#f5f0e6]/65">Support</p>
            <Link href="/support" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
              Customer Support
            </Link>
            <Link href="/policies/shipping" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
              Shipping &amp; Cancellations
            </Link>
            <Link href="/policies/returns" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
              Returns &amp; Refunds
            </Link>
            <a
              href="mailto:support@belong.example"
              className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]"
            >
              support@belong.example
            </a>
          </nav>

          <nav aria-label="Company" className="flex flex-col gap-1.5 text-xs">
            <p className="mb-1.5 uppercase tracking-[0.18em] text-[#f5f0e6]/65">Company</p>
            <Link href="/about" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
              About Belong
            </Link>
            <Link href="/policies/privacy" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
              Privacy Policy
            </Link>
            <Link href="/policies/terms" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
              Terms of Service
            </Link>
            <Link href="/account" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
              Account &amp; Orders
            </Link>
          </nav>
        </div>

        <div className="mt-14 border-t border-[#f5f0e6]/12 pt-8">
          <p
            aria-hidden="true"
            className="select-none text-center text-[clamp(3.25rem,14vw,9.5rem)] font-semibold leading-none tracking-[0.22em] text-[#f5f0e6]/10"
          >
            BELONG
          </p>
          <p className="mt-6 text-center text-[11px] uppercase tracking-[0.18em] text-[#f5f0e6]/65">
            © {new Date().getFullYear()} BELONG. Pre-launch storefront preview.
          </p>
        </div>
      </div>
    </footer>
  );
}
