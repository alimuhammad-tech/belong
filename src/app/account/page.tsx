'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { formatInrFromPaise } from '@/lib/format';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import type { OrderDto } from '@/modules/orders/orders.types';

export default function AccountPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/orders?limit=20', { cache: 'no-store' })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setUnauthenticated(true);
          return;
        }
        if (!res.ok) {
          setError('Unable to load your order history right now.');
          return;
        }
        const data = (await res.json()) as { orders?: OrderDto[] };
        setOrders(data.orders ?? []);
      })
      .catch(() => {
        if (active) setError('Network error while loading your order history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push('/');
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader />

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#111111]/15 pb-5">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-[#57524b]">Customer Portal</p>
            <h1 className="mt-1 text-3xl font-medium uppercase tracking-tight">
              Account &amp; Orders
            </h1>
          </div>
          {!unauthenticated && !loading ? (
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="border border-[#111111]/30 px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#111111] hover:border-[#111111]"
            >
              {signingOut ? 'Signing Out...' : 'Sign Out'}
            </button>
          ) : null}
        </div>

        {loading ? (
          <p className="mt-8 text-sm text-[#57524b]">Loading account...</p>
        ) : error ? (
          <p
            role="alert"
            className="mt-8 border border-[#b42318]/30 bg-[#b42318]/10 p-4 text-xs text-[#b42318]"
          >
            {error}
          </p>
        ) : unauthenticated ? (
          <div className="mt-8 border border-[#111111]/15 bg-[#ebe3d5] p-10 text-center">
            <h2 className="text-xl font-medium uppercase tracking-wide">Sign In to BELONG</h2>
            <p className="mt-2 text-sm text-[#57524b]">
              View order history, track shipments, and manage saved addresses.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                href="/login?next=/account"
                className="bg-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6]"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="border border-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#111111]"
              >
                Create Account
              </Link>
            </div>
          </div>
        ) : (
          <section className="mt-8">
            <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-[#57524b]">
              Recent Orders
            </h2>
            {orders.length === 0 ? (
              <div className="mt-4 border border-[#111111]/15 bg-[#ebe3d5] p-8 text-center">
                <p className="text-sm text-[#57524b]">You have not placed any orders yet.</p>
                <Link
                  href="/products"
                  className="mt-4 inline-block bg-[#111111] px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-[#f5f0e6]"
                >
                  Shop Collection
                </Link>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#111111]/12 border border-[#111111]/15 bg-[#ebe3d5]/50">
                {orders.map((order) => (
                  <Link
                    key={order.id}
                    href={`/orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-4 p-5 hover:bg-[#ebe3d5]"
                  >
                    <div>
                      <p className="text-sm font-medium">{order.orderNumber}</p>
                      <p className="mt-0.5 text-xs text-[#57524b]">
                        {new Date(order.createdAt).toLocaleDateString('en-IN')} ·{' '}
                        {order.status.replaceAll('_', ' ')}
                      </p>
                    </div>
                    <p className="text-sm font-medium">{formatInrFromPaise(order.totalPaise)} →</p>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
      <StorefrontFooter />
    </div>
  );
}
