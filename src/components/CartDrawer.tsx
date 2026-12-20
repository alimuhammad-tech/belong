'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useCart } from '@/components/CartContext';
import { formatInrFromPaise } from '@/lib/format';

export function CartDrawer() {
  const { cart, itemCount, loading, error, isDrawerOpen, closeDrawer, updateQty, removeItem } =
    useCart();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isDrawerOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [isDrawerOpen, closeDrawer]);

  if (!isDrawerOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0b0b0b]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
    >
      <button
        type="button"
        aria-label="Close bag backdrop"
        onClick={closeDrawer}
        className="flex-1 cursor-default bg-transparent"
      />

      <div className="flex h-full w-full max-w-md flex-col border-l border-[#111111]/15 bg-[#f3ede3] text-[#111111]">
        <div className="flex items-center justify-between border-b border-[#111111]/15 px-6 py-4">
          <h2 className="text-sm font-medium uppercase tracking-[0.2em]">Your Bag ({itemCount})</h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeDrawer}
            aria-label="Close bag"
            className="inline-flex h-9 w-9 items-center justify-center border border-[#111111]/20 text-xs hover:bg-[#111111] hover:text-[#f5f0e6]"
          >
            ✕
          </button>
        </div>

        {error ? (
          <div
            role="alert"
            className="border-b border-[#b42318]/25 bg-[#b42318]/10 px-6 py-2.5 text-xs text-[#b42318]"
          >
            {error}
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-sm text-[#57524b]">Your bag is currently empty.</p>
              <Link
                href="/products"
                onClick={closeDrawer}
                className="mt-5 border border-[#111111] bg-[#111111] px-6 py-3 text-xs uppercase tracking-[0.18em] text-[#f5f0e6] hover:bg-transparent hover:text-[#111111]"
              >
                Explore Collection
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[#111111]/12">
              {cart.items.map((item) => (
                <li key={item.id} className="py-4 first:pt-0">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium tracking-wide">{item.productTitle}</p>
                      <p className="mt-0.5 text-xs text-[#57524b]">
                        {item.variantTitle} · {item.sku}
                      </p>
                      {item.mode === 'preorder' ? (
                        <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-[#9a6700]">
                          Pre-order
                          {item.dispatchDate ? ` · Est. dispatch ${item.dispatchDate}` : ''}
                        </p>
                      ) : null}
                    </div>
                    <p className="text-sm font-medium">{formatInrFromPaise(item.lineTotalPaise)}</p>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center border border-[#111111]/25">
                      <button
                        type="button"
                        disabled={loading || item.qty <= 1}
                        onClick={() => void updateQty(item.id, item.qty - 1)}
                        aria-label={`Decrease quantity for ${item.productTitle}`}
                        className="h-8 w-8 text-sm disabled:opacity-35"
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
                        className="h-8 w-8 text-sm disabled:opacity-35"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void removeItem(item.id)}
                      className="text-xs uppercase tracking-[0.14em] text-[#57524b] underline underline-offset-4 hover:text-[#111111]"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cart.items.length > 0 ? (
          <div className="border-t border-[#111111]/15 bg-[#ebe3d5] px-6 py-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#57524b]">Subtotal</span>
              <span className="font-semibold">
                {formatInrFromPaise(cart.estimatedSubtotalPaise)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#57524b]">
              Shipping and taxes calculated at checkout.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/checkout"
                onClick={closeDrawer}
                className="block w-full bg-[#111111] px-5 py-3.5 text-center text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6] hover:bg-[#111111]/90"
              >
                Proceed to Checkout →
              </Link>
              <Link
                href="/cart"
                onClick={closeDrawer}
                className="block w-full border border-[#111111]/30 px-5 py-2.5 text-center text-xs uppercase tracking-[0.16em] text-[#111111] hover:border-[#111111]"
              >
                View Full Bag
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
