'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCart } from '@/components/CartContext';
import { formatInrFromPaise } from '@/lib/format';
import { resolveMediaUrl } from '@/lib/media-url';
import type { ProductDto } from '@/modules/catalogue/catalogue.types';
import type { ReviewDto } from '@/modules/marketing/marketing.types';

interface ProductDetailClientProps {
  product: ProductDto;
  reviews: ReviewDto[];
}

export function ProductDetailClient({ product, reviews }: ProductDetailClientProps) {
  const router = useRouter();
  const { addItem, loading: cartLoading, error: cartError } = useCart();

  const [selectedVariantId, setSelectedVariantId] = useState(product.variants[0]?.id ?? '');
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const [wishlistNotice, setWishlistNotice] = useState<string | null>(null);
  const [wishlistSaving, setWishlistSaving] = useState(false);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];

  const handleAddToBag = async (redirectToCheckout: boolean) => {
    if (!selectedVariant) return;
    const ok = await addItem({
      variantId: selectedVariant.id,
      qty,
      mode: 'ready',
      batchId: null,
    });
    if (ok && redirectToCheckout) {
      router.push('/checkout');
    }
  };

  const handleWishlist = async () => {
    if (!selectedVariant) return;
    setWishlistSaving(true);
    setWishlistNotice(null);
    try {
      const res = await fetch('/api/v1/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variantId: selectedVariant.id }),
      });
      if (res.status === 401) {
        setWishlistNotice('Sign in to save items to your wishlist.');
        return;
      }
      if (!res.ok) {
        setWishlistNotice('Unable to save to wishlist right now.');
        return;
      }
      setWishlistNotice('Saved to your wishlist.');
    } catch {
      setWishlistNotice('Network error while saving to wishlist.');
    } finally {
      setWishlistSaving(false);
    }
  };

  const mediaList =
    product.media.length > 0
      ? product.media
      : [
          {
            id: 'placeholder-1',
            objectKey: '',
            altText: `${product.title} — Studio View`,
            mediaType: 'image' as const,
            sortOrder: 0,
          },
        ];

  const activeMedia = mediaList[activeMediaIndex] ?? mediaList[0]!;

  return (
    <div className="pb-20 lg:pb-0">
      <div className="mt-6 grid items-start gap-10 lg:grid-cols-12">
        {/* Left: Gallery (Thumbnails + Primary 4:5 Frame) */}
        <div className="flex min-w-0 flex-col-reverse gap-4 sm:flex-row sm:items-start lg:col-span-7">
          {mediaList.length > 1 ? (
            <div className="flex shrink-0 gap-3 overflow-x-auto sm:w-20 sm:flex-col">
              {mediaList.map((item, idx) => {
                const thumbUrl = resolveMediaUrl(item.objectKey);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveMediaIndex(idx)}
                    aria-label={`View media ${idx + 1}`}
                    className={`relative flex aspect-[4/5] w-16 shrink-0 items-center justify-center overflow-hidden border text-[10px] uppercase tracking-wider sm:w-full ${
                      idx === activeMediaIndex
                        ? 'border-[#111111] bg-[#e6ddd0]'
                        : 'border-[#111111]/15 bg-[#ebe3d5]/60 text-[#57524b]'
                    }`}
                  >
                    {thumbUrl && item.mediaType !== 'video' ? (
                      <Image
                        src={thumbUrl}
                        alt={item.altText ?? `${product.title} view ${idx + 1}`}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    ) : (
                      <span>{item.mediaType === 'video' ? 'Video' : `0${idx + 1}`}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : null}

          {(() => {
            const activeUrl = resolveMediaUrl(activeMedia.objectKey);
            return (
              <div className="relative flex aspect-[4/5] min-w-0 w-full flex-1 flex-col items-center justify-center overflow-hidden border border-[#111111]/15 bg-[#e6ddd0] text-center">
                {activeUrl && activeMedia.mediaType !== 'video' ? (
                  <Image
                    src={activeUrl}
                    alt={activeMedia.altText ?? `${product.title} — Studio View`}
                    fill
                    priority
                    sizes="(min-width: 1024px) 58vw, 100vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="p-8">
                    <p className="text-xs uppercase tracking-[0.2em] text-[#57524b]">
                      {activeMedia.mediaType === 'video' ? 'Product Video' : 'Studio Photography'}
                    </p>
                    <p className="mt-2 text-sm text-[#111111]/80">{activeMedia.altText}</p>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Right: Purchase Panel */}
        <div className="min-w-0 lg:col-span-5">
          <p className="text-xs uppercase tracking-[0.2em] text-[#57524b]">
            {product.collections[0]?.title ?? 'BELONG'} Collection
          </p>
          <h1 className="mt-2 text-3xl font-medium uppercase tracking-tight">{product.title}</h1>

          {selectedVariant ? (
            <div className="mt-3 flex flex-wrap items-baseline gap-3">
              <p className="text-xl font-medium">
                {formatInrFromPaise(selectedVariant.pricePaise)}
              </p>
              {selectedVariant.mrpPaise && selectedVariant.mrpPaise > selectedVariant.pricePaise ? (
                <p className="text-sm text-[#57524b] line-through">
                  {formatInrFromPaise(selectedVariant.mrpPaise)}
                </p>
              ) : null}
              <span className="text-xs text-[#57524b]">Inclusive of all taxes</span>
            </div>
          ) : null}

          {product.description ? (
            <p className="mt-4 text-sm leading-relaxed text-[#57524b]">{product.description}</p>
          ) : null}

          {/* Variant Selector */}
          {product.variants.length > 0 ? (
            <div className="mt-6">
              <p className="text-xs uppercase tracking-[0.16em] text-[#57524b]">
                Variant: <span className="text-[#111111]">{selectedVariant?.title}</span>
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {product.variants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    aria-pressed={variant.id === selectedVariant?.id}
                    className={`border px-4 py-2 text-xs uppercase tracking-[0.14em] transition ${
                      variant.id === selectedVariant?.id
                        ? 'border-[#111111] bg-[#111111] text-[#f5f0e6]'
                        : 'border-[#111111]/25 bg-transparent text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    {variant.title}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Quantity */}
          <div className="mt-6 flex items-center gap-4">
            <span className="text-xs uppercase tracking-[0.16em] text-[#57524b]">Quantity</span>
            <div className="inline-flex items-center border border-[#111111]/25">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="h-10 w-10 text-sm"
              >
                −
              </button>
              <span className="min-w-[2.25rem] text-center text-xs font-medium">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(20, q + 1))}
                aria-label="Increase quantity"
                className="h-10 w-10 text-sm"
              >
                +
              </button>
            </div>
          </div>

          {cartError ? (
            <p role="alert" className="mt-4 text-xs text-[#b42318]">
              {cartError}
            </p>
          ) : null}

          {/* Primary Actions */}
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              disabled={!selectedVariant || cartLoading}
              onClick={() => void handleAddToBag(false)}
              className="w-full bg-[#111111] px-6 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6] transition hover:bg-[#111111]/90 disabled:opacity-50"
            >
              {cartLoading ? 'Adding...' : 'Add to Bag'}
            </button>
            <button
              type="button"
              disabled={!selectedVariant || cartLoading}
              onClick={() => void handleAddToBag(true)}
              className="w-full border border-[#111111] bg-transparent px-6 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-[#111111] transition hover:bg-[#111111] hover:text-[#f5f0e6] disabled:opacity-50"
            >
              Buy Now
            </button>
            <button
              type="button"
              disabled={!selectedVariant || wishlistSaving}
              onClick={() => void handleWishlist()}
              className="w-full border border-[#111111]/25 px-6 py-2.5 text-xs uppercase tracking-[0.16em] text-[#57524b] hover:border-[#111111] hover:text-[#111111]"
            >
              {wishlistSaving ? 'Saving...' : 'Save to Wishlist'}
            </button>
          </div>

          {wishlistNotice ? (
            <p className="mt-2 text-xs text-[#57524b]">
              {wishlistNotice}{' '}
              {wishlistNotice.includes('Sign in') ? (
                <Link href="/login" className="underline underline-offset-4">
                  Sign in
                </Link>
              ) : null}
            </p>
          ) : null}

          {/* Accordions matching Concept Board 1 */}
          <div className="mt-8 divide-y divide-[#111111]/15 border-y border-[#111111]/15">
            <details open className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium uppercase tracking-[0.16em]">
                <span>Product Details &amp; Specifications</span>
                <span aria-hidden="true" className="group-open:hidden">
                  +
                </span>
                <span aria-hidden="true" className="hidden group-open:inline">
                  −
                </span>
              </summary>
              <div className="mt-3 text-xs leading-relaxed text-[#57524b]">
                {product.specifications && Object.keys(product.specifications).length > 0 ? (
                  <dl className="divide-y divide-[#111111]/10">
                    {Object.entries(product.specifications).map(([key, value]) => (
                      <div key={key} className="flex justify-between py-2">
                        <dt>{key}</dt>
                        <dd className="font-medium text-[#111111]">{String(value)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p>Crafted for organized everyday carry. SKU: {selectedVariant?.sku ?? 'N/A'}.</p>
                )}
              </div>
            </details>

            <details className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium uppercase tracking-[0.16em]">
                <span>Materials &amp; Care</span>
                <span aria-hidden="true" className="group-open:hidden">
                  +
                </span>
                <span aria-hidden="true" className="hidden group-open:inline">
                  −
                </span>
              </summary>
              <p className="mt-3 text-xs leading-relaxed text-[#57524b]">
                Wipe clean with a soft damp cloth. Avoid prolonged direct sunlight or harsh
                solvents.
              </p>
            </details>

            <details className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium uppercase tracking-[0.16em]">
                <span>Shipping &amp; Cancellations</span>
                <span aria-hidden="true" className="group-open:hidden">
                  +
                </span>
                <span aria-hidden="true" className="hidden group-open:inline">
                  −
                </span>
              </summary>
              <p className="mt-3 text-xs leading-relaxed text-[#57524b]">
                Location-based shipping fees are calculated at checkout. Full pre-dispatch
                cancellations refund the entire paid amount including shipping; coupon discounts
                cannot be re-claimed.
              </p>
            </details>
          </div>
        </div>
      </div>

      {/* Verified Customer Reviews */}
      <section
        className="mt-16 border-t border-[#111111]/15 pt-10"
        aria-labelledby="reviews-heading"
      >
        <h2 id="reviews-heading" className="text-lg font-medium uppercase tracking-[0.14em]">
          Verified Reviews ({reviews.length})
        </h2>
        {reviews.length === 0 ? (
          <p className="mt-3 text-sm text-[#57524b]">No approved reviews yet for this piece.</p>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {reviews.map((review) => (
              <article key={review.id} className="border border-[#111111]/15 bg-[#ebe3d5]/60 p-5">
                <p className="text-xs font-medium uppercase tracking-[0.16em]">
                  Rating: {review.rating} / 5
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#111111]/85">{review.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Mobile Sticky Purchase Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-[#111111]/15 bg-[#f3ede3]/95 px-4 py-3 backdrop-blur lg:hidden">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide">{product.title}</p>
          {selectedVariant ? (
            <p className="text-xs text-[#57524b]">
              {formatInrFromPaise(selectedVariant.pricePaise)}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          disabled={!selectedVariant || cartLoading}
          onClick={() => void handleAddToBag(false)}
          className="bg-[#111111] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-[#f5f0e6] disabled:opacity-50"
        >
          Add to Bag
        </button>
      </div>
    </div>
  );
}
