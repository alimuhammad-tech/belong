import Image from 'next/image';
import Link from 'next/link';
import { HeroCarousel } from '@/components/HeroCarousel';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { getServerEnv } from '@/lib/env';
import { resolveMediaUrl } from '@/lib/media-url';
import {
  formatInrFromPaise,
  listCachedPublicCollections,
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
      listCachedPublicCollections(),
    ]);
    return { products: page.items, collections, dbError: false };
  } catch {
    return { products: [], collections: [], dbError: true };
  }
}

export default async function HomePage() {
  const { products, collections, dbError } = await loadHomeData();
  const r2PublicBaseUrl = getServerEnv().R2_PUBLIC_BASE_URL ?? null;

  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader collections={collections} />

      <main id="main-content">
        {/* 1. Hero Section — 3-Slide Carousel */}
        <HeroCarousel />

        {/* 2. Illustrative Video Section (Placeholder) */}
        <section
          aria-labelledby="brand-film-heading"
          className="w-full border-b border-[#f5f0e6]/15 bg-[#0b0b0b]"
        >
          <div className="relative flex aspect-[4/5] w-full flex-col items-center justify-center overflow-hidden bg-[#141414] px-6 py-12 text-center sm:aspect-[16/9] sm:max-h-[640px]">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#f5f0e6]/40 bg-[#0b0b0b]/60 text-sm text-[#f5f0e6]">
              ▶
            </div>
            <p className="mt-4 text-[11px] uppercase tracking-[0.24em] text-[#b5afa4]">
              Illustrative Brand Film
            </p>
            <h2
              id="brand-film-heading"
              className="mt-1.5 text-lg font-medium uppercase tracking-[0.14em] text-[#f5f0e6] sm:text-xl"
            >
              Video Placeholder
            </h2>
            <p className="mt-2 max-w-md text-xs text-[#b5afa4]">
              Full-width responsive slot reserved for the BELONG brand film (16:9 desktop · 4:5
              mobile).
            </p>
          </div>
        </section>

        {/* 3. Product Listing — Shopify Video Reference (Real Admin Products Only) */}
        <section
          aria-labelledby="collections-listing-heading"
          className="bg-[#f3ede3] px-4 py-14 text-[#111111] sm:px-6 sm:py-20"
        >
          <div className="mx-auto max-w-6xl">
            <div className="text-center">
              <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#57524b]">
                01 — The Collections
              </p>
              <h2
                id="collections-listing-heading"
                className="mt-2 text-xl font-medium tracking-tight text-[#111111] sm:text-2xl"
              >
                Accessories built to carry the way you live.
              </h2>
            </div>

            {dbError ? (
              <p className="mt-10 text-center text-sm text-[#57524b]">
                Catalogue preview is temporarily unavailable. Please refresh shortly.
              </p>
            ) : products.length === 0 ? (
              <div className="mx-auto mt-10 max-w-2xl rounded-2xl border border-[#111111]/12 bg-[#ebe3d5] px-6 py-16 text-center sm:px-10">
                <p className="text-[11px] uppercase tracking-[0.24em] text-[#57524b]">
                  BELONG Catalogue
                </p>
                <h3 className="mt-3 text-2xl font-medium uppercase tracking-tight text-[#111111]">
                  Our Collection Is Coming Soon
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#57524b]">
                  Something worth carrying is on its way.
                </p>
              </div>
            ) : (
              <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product, index) => {
                  const primaryVariant = product.variants[0];
                  const mediaUrl = resolveMediaUrl(product.media[0]?.objectKey, r2PublicBaseUrl);
                  const mediaAlt =
                    product.media[0]?.altText ?? `${product.title} product photograph`;

                  return (
                    <article
                      key={product.id}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-[#111111]/12 bg-[#ebe3d5]/70 transition hover:border-[#111111]/35"
                    >
                      <Link
                        href={`/products/${product.slug}`}
                        className="relative block aspect-[4/5] w-full overflow-hidden bg-[#e6ddd0]"
                      >
                        {mediaUrl ? (
                          <Image
                            src={mediaUrl}
                            alt={mediaAlt}
                            fill
                            loading={index < 3 ? 'eager' : 'lazy'}
                            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center p-6 text-center text-xs uppercase tracking-[0.18em] text-[#57524b]">
                            {mediaAlt}
                          </span>
                        )}
                      </Link>

                      <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                        <div>
                          <h3 className="text-lg font-semibold uppercase tracking-tight text-[#111111]">
                            <Link href={`/products/${product.slug}`} className="hover:underline">
                              {product.title}
                            </Link>
                          </h3>
                          {product.description ? (
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#57524b]">
                              {product.description}
                            </p>
                          ) : null}
                        </div>

                        <div className="mt-5 flex items-center justify-between gap-3">
                          {primaryVariant ? (
                            <p className="text-base font-semibold text-[#111111]">
                              {formatInrFromPaise(primaryVariant.pricePaise)}
                            </p>
                          ) : (
                            <span />
                          )}
                          <Link
                            href={`/products/${product.slug}`}
                            className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#111111] px-5 py-2 text-xs font-medium text-[#f5f0e6] transition hover:bg-[#111111]/85"
                          >
                            Shop now
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {products.length > 0 ? (
              <div className="mt-10 text-center">
                <Link
                  href="/products"
                  className="inline-flex items-center gap-2 rounded-full border border-[#111111] px-6 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-[#111111] transition hover:bg-[#111111] hover:text-[#f5f0e6]"
                >
                  View Full Catalogue <span aria-hidden="true">→</span>
                </Link>
              </div>
            ) : null}
          </div>
        </section>

        {/* 4A. Bottom Illustrative Video Section 1 — Mokobara Reference (Full-Bleed Campaign Slot) */}
        <section
          aria-labelledby="bottom-video-1-heading"
          className="w-full border-t border-[#f5f0e6]/15 bg-[#0b0b0b]"
        >
          <div className="relative flex aspect-[4/5] w-full flex-col items-center justify-center overflow-hidden bg-[#141414] px-6 py-12 text-center sm:aspect-[16/9] sm:max-h-[600px]">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#f5f0e6]/40 bg-[#0b0b0b]/60 text-sm text-[#f5f0e6]">
              ▶
            </div>
            <p className="mt-4 text-[11px] uppercase tracking-[0.24em] text-[#b5afa4]">
              Designed For Everyday Carry
            </p>
            <h2
              id="bottom-video-1-heading"
              className="mt-1.5 text-lg font-medium uppercase tracking-[0.14em] text-[#f5f0e6] sm:text-xl"
            >
              Campaign Video Placeholder 01
            </h2>
            <p className="mt-2 max-w-md text-xs text-[#b5afa4]">
              Full-bleed visual showcase slot reserved for lifestyle &amp; campaign motion.
            </p>
          </div>
        </section>

        {/* 4B. Bottom Illustrative Video Section 2 — Mokobara Reference (Craft & Engineering Slot) */}
        <section
          aria-labelledby="bottom-video-2-heading"
          className="w-full border-t border-[#111111]/12 bg-[#ebe3d5] text-[#111111]"
        >
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
            <div className="max-w-xl">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#57524b]">
                Craft &amp; Hardware
              </p>
              <h2
                id="bottom-video-2-heading"
                className="mt-1.5 text-xl font-medium tracking-tight sm:text-2xl"
              >
                Thoughtful hardware, balanced structure, and organized interiors built for daily
                movement.
              </h2>
            </div>
          </div>

          <div className="relative flex aspect-[4/5] w-full flex-col items-center justify-center overflow-hidden border-t border-[#111111]/12 bg-[#181715] px-6 py-12 text-center text-[#f5f0e6] sm:aspect-[16/9] sm:max-h-[580px]">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#f5f0e6]/40 bg-[#0b0b0b]/60 text-sm text-[#f5f0e6]">
              ▶
            </div>
            <p className="mt-4 text-[11px] uppercase tracking-[0.24em] text-[#b5afa4]">
              Materials &amp; Structure
            </p>
            <p className="mt-1.5 text-lg font-medium uppercase tracking-[0.14em]">
              Craftsmanship Video Placeholder 02
            </p>
            <p className="mt-2 max-w-md text-xs text-[#b5afa4]">
              Dedicated slot for exploded-view, stitching, and compartment walkthrough video.
            </p>
          </div>
        </section>
      </main>

      <StorefrontFooter />
    </div>
  );
}
