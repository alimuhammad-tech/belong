'use client';

import Link from 'next/link';
import { useCart } from '@/components/CartContext';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { formatInrFromPaise } from '@/lib/format';

export default function CartPage() {
  const { cart, itemCount, loading, error, updateQty, removeItem } = useCart();

  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-medium uppercase tracking-tight">Your Bag</h1>

        {error ? (
          <p
            role="alert"
            className="mt-4 border border-[#b42318]/30 bg-[#b42318]/10 p-3 text-xs text-[#b42318]"
          >
            {error}
          </p>
        ) : null}

        {cart.items.length === 0 ? (
          <div className="mt-8 border border-[#111111]/15 bg-[#ebe3d5] p-12 text-center">
            <p className="text-sm text-[#57524b]">Your bag is empty.</p>
            <Link
              href="/products"
              className="mt-5 inline-block bg-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6]"
            >
              Continue Shopping
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-10 lg:grid-cols-12">
            <div className="divide-y divide-[#111111]/15 border-y border-[#111111]/15 lg:col-span-8">
              {cart.items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-4 py-6 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-base font-medium uppercase tracking-wide">
                      {item.productTitle}
                    </p>
                    <p className="mt-1 text-xs text-[#57524b]">
                      {item.variantTitle} · {item.sku}
                    </p>
                    {item.mode === 'preorder' ? (
                      <p className="mt-1 text-xs text-[#9a6700]">
                        Pre-order{item.dispatchDate ? ` · Est. dispatch ${item.dispatchDate}` : ''}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-6">
                    <div className="inline-flex items-center border border-[#111111]/25">
                      <button
                        type="button"
                        disabled={loading || item.qty <= 1}
                        onClick={() => void updateQty(item.id, item.qty - 1)}
                        aria-label={`Decrease quantity for ${item.productTitle}`}
                        className="h-9 w-9 text-sm disabled:opacity-35"
                      >
                        −
                      </button>
                      <span
                        aria-live="polite"
                        className="min-w-[2rem] text-center text-xs font-medium"
                      >
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        disabled={loading || item.qty >= 20}
                        onClick={() => void updateQty(item.id, item.qty + 1)}
                        aria-label={`Increase quantity for ${item.productTitle}`}
                        className="h-9 w-9 text-sm disabled:opacity-35"
                      >
                        +
                      </button>
                    </div>

                    <p className="min-w-[5rem] text-right text-sm font-medium">
                      {formatInrFromPaise(item.lineTotalPaise)}
                    </p>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void removeItem(item.id)}
                      aria-label={`Remove ${item.productTitle}`}
                      className="text-xs text-[#57524b] hover:text-[#111111]"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <aside className="border border-[#111111]/15 bg-[#ebe3d5] p-6 lg:col-span-4">
              <h2 className="text-xs font-medium uppercase tracking-[0.2em]">Order Summary</h2>
              <div className="mt-5 space-y-3 border-b border-[#111111]/15 pb-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#57524b]">Subtotal ({itemCount} items)</span>
                  <span className="font-medium">
                    {formatInrFromPaise(cart.estimatedSubtotalPaise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#57524b]">Shipping</span>
                  <span className="text-xs text-[#57524b]">Calculated at checkout</span>
                </div>
              </div>
              <div className="mt-4 flex justify-between text-base font-medium">
                <span>Estimated Total</span>
                <span>{formatInrFromPaise(cart.estimatedSubtotalPaise)}</span>
              </div>
              <Link
                href="/checkout"
                className="mt-6 block w-full bg-[#111111] px-5 py-3.5 text-center text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6]"
              >
                Proceed to Checkout →
              </Link>
              <p className="mt-3 text-center text-xs text-[#57524b]">
                Secure &amp; server-verified checkout
              </p>
            </aside>
          </div>
        )}
      </main>
      <StorefrontFooter />
    </div>
  );
}
