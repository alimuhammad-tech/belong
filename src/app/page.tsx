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
      listPublicProducts({ limit: 6 }),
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
          { id: 'entry', slug: 'entry', title: 'Entry', description: 'Everyday essentials.' },
          { id: 'core', slug: 'core', title: 'Core', description: 'Signature silhouettes.' },
        ];

  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader collections={collections} />

      <main id="main-content">
        {/* Full-width hero slideshow placeholder */}
        <section
          aria-label="Hero showcase"
          className="relative flex min-h-[68vh] w-full flex-col justify-end border-b border-[#f5f0e6]/15 bg-gradient-to-b from-[#171614] via-[#100f0e] to-[#0b0b0b] px-4 py-12 sm:px-8"
        >
          <div className="mx-auto w-full max-w-6xl">
            <p className="text-xs uppercase tracking-[0.24em] text-[#f5f0e6]/60">
              Hero Slideshow Placeholder
            </p>
            <h1 className="mt-3 max-w-xl text-3xl font-light tracking-wide sm:text-5xl">BELONG</h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#f5f0e6]/75">
              Entry &amp; Core collections. Approved product photography and campaign assets will
              appear here.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/products"
                className="border border-[#f5f0e6] bg-[#f5f0e6] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#0b0b0b] transition hover:bg-[#f5f0e6]/90"
              >
                Explore Catalogue
              </Link>
              <Link
                href="/products?collection=core"
                className="border border-[#f5f0e6]/40 px-6 py-3 text-xs uppercase tracking-[0.18em] text-[#f5f0e6] transition hover:border-[#f5f0e6]"
              >
                Core Collection
              </Link>
            </div>
          </div>
        </section>

        {/* Collections strip */}
        <section aria-label="Collections" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {displayCollections.map((col) => (
              <Link
                key={col.slug}
                href={`/products?collection=${col.slug}`}
                className="group border border-[#f5f0e6]/15 bg-[#121110] p-8 transition hover:border-[#f5f0e6]/50"
              >
                <p className="text-xs uppercase tracking-[0.2em] text-[#f5f0e6]/60">Collection</p>
                <h2 className="mt-2 text-2xl font-light tracking-wide">{col.title}</h2>
                {col.description ? (
                  <p className="mt-2 text-sm text-[#f5f0e6]/70">{col.description}</p>
                ) : null}
              </Link>
            ))}
          </div>
        </section>

        {/* Full-width video placeholder */}
        <section
          aria-label="Campaign film"
          className="w-full border-y border-[#f5f0e6]/15 bg-[#11100f] px-4 py-16 text-center sm:px-8"
        >
          <div className="mx-auto max-w-4xl border border-dashed border-[#f5f0e6]/25 px-6 py-16">
            <p className="text-xs uppercase tracking-[0.24em] text-[#f5f0e6]/60">
              Full-Width Video Placeholder
            </p>
            <p className="mt-2 text-sm text-[#f5f0e6]/75">
              Reserved for approved mobile-first campaign film.
            </p>
          </div>
        </section>

        {/* Featured published products */}
        <section aria-label="Featured products" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-light uppercase tracking-[0.18em]">Catalogue</h2>
            <Link
              href="/products"
              className="text-xs uppercase tracking-[0.16em] text-[#f5f0e6]/75 underline"
            >
              View All
            </Link>
          </div>

          {dbError ? (
            <div className="mt-8 border border-[#f5f0e6]/15 p-8 text-center text-sm text-[#f5f0e6]/70">
              Catalogue temporarily unavailable. Please try again shortly.
            </div>
          ) : products.length === 0 ? (
            <div className="mt-8 border border-[#f5f0e6]/15 p-8 text-center text-sm text-[#f5f0e6]/70">
              No published products yet.
            </div>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => {
                const primaryVariant = product.variants[0];
                return (
                  <Link
                    key={product.id}
                    href={`/products/${product.slug}`}
                    className="group border border-[#f5f0e6]/15 bg-[#121110] transition hover:border-[#f5f0e6]/50"
                  >
                    <div className="flex aspect-[4/5] items-center justify-center border-b border-[#f5f0e6]/10 bg-[#181614] p-6 text-center text-xs uppercase tracking-[0.18em] text-[#f5f0e6]/50">
                      {product.media[0]?.altText ?? 'Product Image Placeholder'}
                    </div>
                    <div className="p-5">
                      <h3 className="text-base font-normal tracking-wide">{product.title}</h3>
                      {primaryVariant ? (
                        <p className="mt-1 text-sm text-[#f5f0e6]/75">
                          {formatInrFromPaise(primaryVariant.pricePaise)}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>
      <StorefrontFooter />
    </div>
  );
}
