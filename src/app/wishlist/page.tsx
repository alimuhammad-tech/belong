'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useCart } from '@/components/CartContext';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { formatInrFromPaise } from '@/lib/format';
import type { WishlistItemDto } from '@/modules/marketing/marketing.types';

export default function WishlistPage() {
  const { addItem } = useCart();
  const [items, setItems] = useState<WishlistItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unauthenticated, setUnauthenticated] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/wishlist?limit=50', { cache: 'no-store' })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setUnauthenticated(true);
          return;
        }
        if (!res.ok) {
          setError('Unable to load your wishlist right now.');
          return;
        }
        const data = (await res.json()) as { items?: WishlistItemDto[] };
        setItems(data.items ?? []);
      })
      .catch(() => {
        if (active) setError('Network error while loading your wishlist.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRemove = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/wishlist/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        setError('Unable to remove item from wishlist.');
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setError('Network error while removing item from wishlist.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#57524b]">Saved</p>
        <h1 className="mt-1 text-3xl font-medium uppercase tracking-tight">Wishlist</h1>

        {loading ? (
          <p className="mt-8 text-sm text-[#57524b]">Loading wishlist...</p>
        ) : error ? (
          <p
            role="alert"
            className="mt-8 border border-[#b42318]/30 bg-[#b42318]/10 p-4 text-xs text-[#b42318]"
          >
            {error}
          </p>
        ) : unauthenticated ? (
          <div className="mt-8 border border-[#111111]/15 bg-[#ebe3d5] p-10 text-center">
            <p className="text-sm text-[#57524b]">Sign in to view and manage your saved pieces.</p>
            <Link
              href="/login?next=/wishlist"
              className="mt-5 inline-block bg-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6]"
            >
              Sign In
            </Link>
          </div>
        ) : items.length === 0 ? (
          <div className="mt-8 border border-[#111111]/15 bg-[#ebe3d5] p-10 text-center">
            <p className="text-sm text-[#57524b]">Your wishlist is empty.</p>
            <Link
              href="/products"
              className="mt-5 inline-block bg-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6]"
            >
              Explore Collection
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <article key={item.id} className="border border-[#111111]/15 bg-[#ebe3d5]/60 p-5">
                <Link
                  href={`/products/${item.productSlug}`}
                  className="block text-base font-medium uppercase tracking-wide hover:underline"
                >
                  {item.productTitle}
                </Link>
                <p className="mt-1 text-xs text-[#57524b]">
                  {item.variantTitle} · {item.sku}
                </p>
                <p className="mt-2 text-sm font-medium">{formatInrFromPaise(item.pricePaise)}</p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void addItem({ variantId: item.variantId, qty: 1, mode: 'ready' })
                    }
                    className="flex-1 bg-[#111111] px-4 py-2 text-xs uppercase tracking-[0.14em] text-[#f5f0e6]"
                  >
                    Add to Bag
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemove(item.id)}
                    className="border border-[#111111]/25 px-3 py-2 text-xs uppercase tracking-[0.14em] text-[#57524b] hover:border-[#111111] hover:text-[#111111]"
                  >
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
      <StorefrontFooter />
    </div>
  );
}
