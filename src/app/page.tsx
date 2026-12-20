import Link from 'next/link';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import {
  formatInrFromPaise,
  listPublicCollections,
  listPublicProducts,
  type CollectionDto,
  type ProductDto,
} from '@/modules/catalogue';

export const revalidate = 60;

async function loadHomeData(): Promise<{
  products: ProductDto[];
  collections: CollectionDto[];
  dbError: boolean;
}> {
  try {
    const [page, collections] = await Promise.all([
      listPublicProducts({ limit: 3 }),
      listPublicCollections(),
    ]);
    return { products: page.items, collections, dbError: false };
  } catch {
    return { products: [], collections: [], dbError: true };
  }
}

export default async function HomePage() {
  const { products, collections, dbError } = await loadHomeData();
  const displayCollections =
    collections.length > 0
      ? collections
      : [
          {
            id: 'entry',
            slug: 'entry',
            title: 'Entry',
            description: 'Accessible everyday essentials.',
          },
          {
            id: 'core',
            slug: 'core',
            title: 'Core',
            description: 'Refined silhouettes with stronger design & utility.',
          },
        ];

  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader collections={collections} />

      <main id="main-content">
        {/* Section 2: Full-width Warm Ivory Hero (Concept Board 2) */}
        <section
          aria-label="Hero showcase"
          className="relative flex min-h-[72vh] w-full flex-col justify-center border-b border-[#111111]/15 bg-[#f3ede3] px-4 py-14 text-[#111111] sm:px-8 sm:py-20"
        >
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-12">
            <div className="reveal-fade-up lg:col-span-6">
              <p className="text-xs uppercase tracking-[0.26em] text-[#57524b]">
                The First Collection
              </p>
              <h1 className="mt-4 text-4xl font-semibold uppercase leading-[1.04] tracking-tight sm:text-6xl">
                Carry
                <br />
                What
                <br />
                Matters.
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-[#57524b]">
                Functional bags for everyday life — balanced silhouettes across our Entry and Core
                collections.
              </p>
              <div className="mt-8">
                <Link
                  href="/products"
                  className="inline-flex items-center gap-2 border border-[#111111] bg-[#111111] px-6 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6] transition hover:bg-transparent hover:text-[#111111]"
                >
                  Explore Collection <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="flex aspect-[4/5] w-full flex-col items-center justify-center border border-[#111111]/15 bg-[#e6ddd0] p-8 text-center">
                <p className="text-[11px] uppercase tracking-[0.22em] text-[#57524b]">
                  Hero Photography Placeholder
                </p>
                <p className="mt-2 max-w-xs text-xs text-[#57524b]/90">
                  Reserved for approved studio &amp; lifestyle hero imagery (WebP / AVIF).
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Collection Introduction (Entry & Core) */}
        <section
          aria-labelledby="collections-heading"
          className="border-b border-[#f5f0e6]/15 bg-[#0b0b0b] px-4 py-16 sm:px-6 sm:py-20"
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex items-end justify-between border-b border-[#f5f0e6]/12 pb-5">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-[#b5afa4]">Collections</p>
                <h2 id="collections-heading" className="mt-1 text-2xl font-light tracking-wide">
                  Two Focused Lines
                </h2>
              </div>
              <Link
                href="/products"
                className="shrink-0 whitespace-nowrap text-xs uppercase tracking-[0.18em] text-[#f5f0e6]/80 hover:text-[#f5f0e6]"
              >
                Shop All ↗
              </Link>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-2">
              {displayCollections.map((collection) => (
                <Link
                  key={collection.slug}
                  href={`/products?collection=${collection.slug}`}
                  className="group block border border-[#f5f0e6]/15 bg-[#141414] transition hover:border-[#f5f0e6]/50"
                >
                  <div className="flex aspect-[16/10] items-center justify-center border-b border-[#f5f0e6]/12 bg-[#181715] p-6 text-center text-xs uppercase tracking-[0.2em] text-[#b5afa4]">
                    {collection.title} Collection Imagery Placeholder
                  </div>
                  <div className="p-6 sm:p-8">
                    <p className="text-[11px] uppercase tracking-[0.22em] text-[#b5afa4]">
                      Collection
                    </p>
                    <h3 className="mt-1.5 text-xl font-medium uppercase tracking-[0.06em]">
                      {collection.title}
                    </h3>
                    <p className="mt-2 text-sm text-[#f5f0e6]/75">
                      {collection.description ?? 'Curated everyday carry.'}
                    </p>
                    <span className="mt-5 inline-block text-xs uppercase tracking-[0.18em] text-[#f5f0e6] group-hover:underline group-hover:underline-offset-4">
                      Explore {collection.title} ↗
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Section 4: Featured Products — Warm Ivory, 1 Product Per Row */}
        <section
          aria-labelledby="featured-heading"
          className="bg-[#f3ede3] px-4 py-16 text-[#111111] sm:px-6 sm:py-24"
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex items-end justify-between border-b border-[#111111]/15 pb-5">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-[#57524b]">
                  Editorial Discovery
                </p>
                <h2 id="featured-heading" className="mt-1 text-2xl font-medium tracking-tight">
                  Featured Silhouettes
                </h2>
              </div>
              <Link
                href="/products"
                className="shrink-0 whitespace-nowrap text-xs uppercase tracking-[0.18em] text-[#111111] hover:underline hover:underline-offset-4"
              >
                View Catalogue ↗
              </Link>
            </div>

            {dbError ? (
              <p className="mt-8 text-sm text-[#57524b]">
                Catalogue preview is temporarily unavailable. Please refresh shortly.
              </p>
            ) : products.length === 0 ? (
              <div className="mt-8 border border-[#111111]/15 bg-[#ebe3d5] p-10 text-center">
                <p className="text-sm text-[#57524b]">
                  No published products yet. Publish products in Admin to populate the featured
                  editorial showcase.
                </p>
                <Link
                  href="/products"
                  className="mt-4 inline-block border border-[#111111] px-5 py-2.5 text-xs uppercase tracking-[0.18em] text-[#111111] hover:bg-[#111111] hover:text-[#f5f0e6]"
                >
                  Open Catalogue
                </Link>
              </div>
            ) : (
              <div className="mt-10 divide-y divide-[#111111]/15">
                {products.map((product, index) => {
                  const primaryVariant = product.variants[0];
                  const isFullWidth = index === 2;
                  const imageFirst = index % 2 === 0;

                  if (isFullWidth) {
                    return (
                      <article key={product.id} className="py-12 first:pt-0 last:pb-0">
                        <div className="border border-[#111111]/15 bg-[#ebe3d5]">
                          <div className="flex aspect-[16/9] w-full items-center justify-center border-b border-[#111111]/12 p-8 text-center text-xs uppercase tracking-[0.2em] text-[#57524b]">
                            {product.media[0]?.altText ?? `${product.title} Lifestyle Placeholder`}
                          </div>
                          <div className="flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-end sm:p-8">
                            <div className="max-w-xl">
                              <p className="text-[11px] uppercase tracking-[0.22em] text-[#57524b]">
                                {product.collections[0]?.title ?? 'BELONG'} Collection
                              </p>
                              <h3 className="mt-1 text-2xl font-medium uppercase tracking-tight">
                                {product.title}
                              </h3>
                              {product.description ? (
                                <p className="mt-2 text-sm leading-relaxed text-[#57524b]">
                                  {product.description}
                                </p>
                              ) : null}
                            </div>
                            <div className="flex flex-col items-start gap-3 sm:items-end">
                              {primaryVariant ? (
                                <p className="text-lg font-medium">
                                  {formatInrFromPaise(primaryVariant.pricePaise)}
                                </p>
                              ) : null}
                              <Link
                                href={`/products/${product.slug}`}
                                className="inline-flex items-center gap-2 border border-[#111111] bg-[#111111] px-5 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6] hover:bg-transparent hover:text-[#111111]"
                              >
                                Explore Product <span aria-hidden="true">↗</span>
                              </Link>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  }

                  return (
                    <article
                      key={product.id}
                      className="grid items-center gap-8 py-12 first:pt-0 last:pb-0 lg:grid-cols-12"
                    >
                      <div className={`lg:col-span-7 ${imageFirst ? 'lg:order-1' : 'lg:order-2'}`}>
                        <Link
                          href={`/products/${product.slug}`}
                          className="group block overflow-hidden border border-[#111111]/15 bg-[#ebe3d5]"
                        >
                          <div className="flex aspect-[4/3] items-center justify-center p-8 text-center text-xs uppercase tracking-[0.2em] text-[#57524b] transition-transform duration-500 group-hover:scale-[1.02]">
                            {product.media[0]?.altText ?? `${product.title} Studio Placeholder`}
                          </div>
                        </Link>
                      </div>

                      <div className={`lg:col-span-5 ${imageFirst ? 'lg:order-2' : 'lg:order-1'}`}>
                        <p className="text-[11px] uppercase tracking-[0.22em] text-[#57524b]">
                          {product.collections[0]?.title ?? 'BELONG'} Collection
                        </p>
                        <h3 className="mt-2 text-2xl font-medium uppercase tracking-tight sm:text-3xl">
                          {product.title}
                        </h3>
                        {primaryVariant ? (
                          <p className="mt-2 text-base font-medium">
                            {formatInrFromPaise(primaryVariant.pricePaise)}
                          </p>
                        ) : null}
                        {product.description ? (
                          <p className="mt-4 text-sm leading-relaxed text-[#57524b]">
                            {product.description}
                          </p>
                        ) : null}
                        {product.variants.length > 1 ? (
                          <p className="mt-4 text-xs uppercase tracking-[0.16em] text-[#57524b]">
                            {product.variants.length} Variants Available
                          </p>
                        ) : null}
                        <div className="mt-6">
                          <Link
                            href={`/products/${product.slug}`}
                            className="inline-flex items-center gap-2 border border-[#111111] px-5 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#111111] transition hover:bg-[#111111] hover:text-[#f5f0e6]"
                          >
                            Explore Product <span aria-hidden="true">↗</span>
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Section 5: Cinematic Product Storytelling (Video Placeholder) */}
        <section
          aria-labelledby="motion-film-heading"
          className="border-y border-[#f5f0e6]/15 bg-[#0b0b0b] px-4 py-16 sm:px-6 sm:py-24"
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-[#b5afa4]">
                  Product Storytelling
                </p>
                <h2
                  id="motion-film-heading"
                  className="mt-1 text-2xl font-medium uppercase tracking-[0.14em]"
                >
                  BELONG — Motion Film
                </h2>
              </div>
              <p className="max-w-sm text-xs leading-relaxed text-[#f5f0e6]/70">
                Responsive 16:9 video slot supporting lazy loading, poster frame, and reduced-motion
                fallback.
              </p>
            </div>

            <div className="mt-8 flex aspect-video w-full flex-col items-center justify-center border border-[#f5f0e6]/20 bg-[#141414] p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#f5f0e6]/40 text-sm">
                ▶
              </div>
              <p className="mt-4 text-xs uppercase tracking-[0.24em] text-[#f5f0e6]">
                Cinematic Product Film Placeholder
              </p>
              <p className="mt-2 max-w-md text-xs text-[#b5afa4]">
                Silhouette · Material &amp; Hardware · Organized Compartments · Everyday Carry
              </p>
            </div>
          </div>
        </section>

        {/* Section 6: Brand Philosophy */}
        <section
          aria-labelledby="philosophy-heading"
          className="bg-[#f3ede3] px-4 py-16 text-[#111111] sm:px-6 sm:py-24"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="text-xs uppercase tracking-[0.22em] text-[#57524b]">Brand Philosophy</p>
              <h2
                id="philosophy-heading"
                className="mt-3 text-3xl font-medium leading-tight tracking-tight sm:text-4xl"
              >
                Thoughtfully designed everyday essentials, built without excess.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#57524b]">
                BELONG focuses on clean geometry, durable hardware, and practical internal
                organization — crafted to transition effortlessly between work, travel, and daily
                city movement.
              </p>
              <div className="mt-7">
                <Link
                  href="/about"
                  className="inline-flex items-center gap-2 border-b border-[#111111] pb-1 text-xs font-medium uppercase tracking-[0.18em] text-[#111111]"
                >
                  Read Our Story ↗
                </Link>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div className="flex aspect-[4/3] items-center justify-center border border-[#111111]/15 bg-[#ebe3d5] p-8 text-center text-xs uppercase tracking-[0.2em] text-[#57524b]">
                Craftsmanship &amp; Material Detail Placeholder
              </div>
            </div>
          </div>
        </section>

        {/* Section 7: Customer Trust (Strictly Grounded in Implemented Policies) */}
        <section
          aria-label="Customer assurances"
          className="border-t border-[#111111]/12 bg-[#ebe3d5] px-4 py-12 text-[#111111] sm:px-6"
        >
          <div className="mx-auto grid max-w-6xl gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="border-l border-[#111111]/25 pl-4">
              <p className="text-xs font-medium uppercase tracking-[0.16em]">Pan-India Shipping</p>
              <p className="mt-1 text-xs text-[#57524b]">
                Location-based shipping fees disclosed upfront at checkout.
              </p>
            </div>
            <div className="border-l border-[#111111]/25 pl-4">
              <p className="text-xs font-medium uppercase tracking-[0.16em]">Secure Checkout</p>
              <p className="mt-1 text-xs text-[#57524b]">
                Server-verified pricing and Razorpay-secured online payments.
              </p>
            </div>
            <div className="border-l border-[#111111]/25 pl-4">
              <p className="text-xs font-medium uppercase tracking-[0.16em]">Cash on Delivery</p>
              <p className="mt-1 text-xs text-[#57524b]">
                ₹0 COD fee on eligible ready-stock orders between ₹499 and ₹5,000.
              </p>
            </div>
            <div className="border-l border-[#111111]/25 pl-4">
              <p className="text-xs font-medium uppercase tracking-[0.16em]">
                Pre-Dispatch Refunds
              </p>
              <p className="mt-1 text-xs text-[#57524b]">
                Full refund including shipping when an entire shipment is cancelled pre-dispatch.
              </p>
            </div>
          </div>
        </section>
      </main>

      <StorefrontFooter />
    </div>
  );
}
