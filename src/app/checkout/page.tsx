'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useCart } from '@/components/CartContext';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { formatInrFromPaise } from '@/lib/format';
import { loadRazorpayCheckoutScript } from '@/lib/razorpay-browser';
import type { CheckoutQuoteDto } from '@/modules/checkout/checkout.types';

interface AddressDto {
  id: string;
  recipientName: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  countryCode: string;
  isDefault: boolean;
}

async function safeJson<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, refreshCart } = useCart();

  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [quote, setQuote] = useState<CheckoutQuoteDto | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cod'>('online');
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<{ quoteId: string; key: string } | null>(null);

  const [newAddress, setNewAddress] = useState({
    recipientName: '',
    postalCode: '',
    city: '',
    state: '',
    line1: '',
    line2: '',
  });

  useEffect(() => {
    let active = true;
    fetch('/api/v1/addresses', { cache: 'no-store' })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setUnauthenticated(true);
          return;
        }
        if (!res.ok) {
          setError('Unable to load saved addresses.');
          return;
        }
        const data = await safeJson<{ addresses?: AddressDto[] }>(res);
        const list = data?.addresses ?? [];
        setAddresses(list);
        if (list[0]) {
          setSelectedAddressId(list[0].id);
        }
      })
      .catch(() => {
        if (active) setError('Network error while loading saved addresses.');
      });
    return () => {
      active = false;
    };
  }, []);

  const hasPreorderOrMixed = cart.items.some((i) => i.mode === 'preorder');
  const effectivePaymentMethod: 'online' | 'cod' = hasPreorderOrMixed ? 'online' : paymentMethod;

  const handleSaveAddress = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAddress(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientName: newAddress.recipientName,
          line1: newAddress.line1,
          ...(newAddress.line2.trim() ? { line2: newAddress.line2.trim() } : {}),
          city: newAddress.city,
          state: newAddress.state,
          postalCode: newAddress.postalCode,
        }),
      });
      const data = await safeJson<{ address?: AddressDto; error?: { message?: string } }>(res);
      if (!res.ok || !data?.address) {
        setError(data?.error?.message ?? 'Unable to save address.');
        return;
      }
      setAddresses((prev) => [data.address!, ...prev]);
      setSelectedAddressId(data.address.id);
      setQuote(null);
      setNewAddress({
        recipientName: '',
        postalCode: '',
        city: '',
        state: '',
        line1: '',
        line2: '',
      });
    } catch {
      setError('Network error while saving address.');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleCalculateQuote = async () => {
    if (!selectedAddressId) {
      setError('Select or add a shipping address first.');
      return;
    }
    setLoadingQuote(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/checkout/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addressId: selectedAddressId,
          ...(couponCode.trim() ? { couponCode: couponCode.trim() } : {}),
        }),
      });
      const data = await safeJson<{ quote?: CheckoutQuoteDto; error?: { message?: string } }>(res);
      if (!res.ok || !data?.quote) {
        setError(data?.error?.message ?? 'Unable to calculate checkout quote.');
        return;
      }
      setQuote(data.quote);
      idempotencyKeyRef.current = { quoteId: data.quote.quoteId, key: crypto.randomUUID() };
    } catch {
      setError('Network error while calculating quote.');
    } finally {
      setLoadingQuote(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!quote) return;
    setPlacingOrder(true);
    setError(null);
    try {
      if (idempotencyKeyRef.current?.quoteId !== quote.quoteId) {
        idempotencyKeyRef.current = { quoteId: quote.quoteId, key: crypto.randomUUID() };
      }
      const res = await fetch('/api/v1/checkout/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKeyRef.current.key,
        },
        body: JSON.stringify({
          quoteId: quote.quoteId,
          paymentMethod: effectivePaymentMethod,
        }),
      });
      const data = await safeJson<{
        order?: {
          id: string;
          orderNumber?: string;
          paymentInitiation?: {
            provider: 'razorpay';
            providerOrderId: string;
            amountPaise: number;
            currency: string;
          };
        };
        error?: { message?: string };
      }>(res);
      if (!res.ok || !data?.order) {
        setError(data?.error?.message ?? 'Unable to place order.');
        return;
      }

      const createdOrder = data.order;
      await refreshCart();

      const razorpayKeyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      if (effectivePaymentMethod === 'online' && createdOrder.paymentInitiation && razorpayKeyId) {
        const loaded = await loadRazorpayCheckoutScript();
        if (loaded && window.Razorpay) {
          const rzp = new window.Razorpay({
            key: razorpayKeyId,
            amount: createdOrder.paymentInitiation.amountPaise,
            currency: createdOrder.paymentInitiation.currency,
            name: 'BELONG',
            description: `Order ${createdOrder.orderNumber ?? createdOrder.id}`,
            order_id: createdOrder.paymentInitiation.providerOrderId,
            theme: { color: '#0b0b0b' },
            handler: (paymentResponse) => {
              void (async () => {
                try {
                  await fetch('/api/v1/payments/verify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      orderId: createdOrder.id,
                      razorpayOrderId: paymentResponse.razorpay_order_id,
                      razorpayPaymentId: paymentResponse.razorpay_payment_id,
                      razorpaySignature: paymentResponse.razorpay_signature,
                    }),
                  });
                } finally {
                  router.push(`/orders/${createdOrder.id}`);
                }
              })();
            },
            modal: {
              ondismiss: () => {
                router.push(`/orders/${createdOrder.id}`);
              },
            },
          });
          rzp.open();
          return;
        }
      }

      router.push(`/orders/${createdOrder.id}`);
    } catch {
      setError('Network error while placing order.');
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <p className="text-xs uppercase tracking-[0.18em] text-[#57524b]">
          Bag › Information › Payment
        </p>
        <h1 className="mt-2 text-3xl font-medium uppercase tracking-tight">Checkout</h1>

        {unauthenticated ? (
          <div className="mt-8 border border-[#111111]/15 bg-[#ebe3d5] p-8">
            <p className="text-sm text-[#111111]">
              A verified account is required to complete checkout.
            </p>
            <Link
              href="/login?next=/checkout"
              className="mt-4 inline-block bg-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6]"
            >
              Sign In to Continue
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-10 lg:grid-cols-12">
            <div className="space-y-8 lg:col-span-7">
              {error ? (
                <p
                  role="alert"
                  className="border border-[#b42318]/30 bg-[#b42318]/10 p-3 text-xs text-[#b42318]"
                >
                  {error}
                </p>
              ) : null}

              <section className="border border-[#111111]/15 bg-[#ebe3d5]/60 p-6">
                <h2 className="text-xs font-medium uppercase tracking-[0.18em]">
                  1. Shipping Address
                </h2>
                {addresses.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    {addresses.map((addr) => (
                      <label
                        key={addr.id}
                        className="flex cursor-pointer items-start gap-3 border border-[#111111]/15 bg-[#f3ede3] p-3 text-xs"
                      >
                        <input
                          type="radio"
                          name="addressId"
                          checked={selectedAddressId === addr.id}
                          onChange={() => {
                            setSelectedAddressId(addr.id);
                            setQuote(null);
                          }}
                          className="mt-0.5"
                        />
                        <span>
                          <strong>{addr.recipientName}</strong>
                          <br />
                          {addr.line1}
                          {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} —{' '}
                          {addr.postalCode}
                        </span>
                      </label>
                    ))}
                  </div>
                ) : null}

                <form
                  onSubmit={(e) => void handleSaveAddress(e)}
                  className="mt-5 grid gap-3 sm:grid-cols-2"
                >
                  <div>
                    <label
                      htmlFor="addr-name"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#57524b]"
                    >
                      Recipient Name
                    </label>
                    <input
                      id="addr-name"
                      required
                      value={newAddress.recipientName}
                      onChange={(e) =>
                        setNewAddress((p) => ({ ...p, recipientName: e.target.value }))
                      }
                      className="mt-1 w-full border border-[#111111]/25 bg-white/75 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="addr-postal"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#57524b]"
                    >
                      PIN Code (6 digits)
                    </label>
                    <input
                      id="addr-postal"
                      required
                      pattern="\d{6}"
                      maxLength={6}
                      inputMode="numeric"
                      value={newAddress.postalCode}
                      onChange={(e) => setNewAddress((p) => ({ ...p, postalCode: e.target.value }))}
                      className="mt-1 w-full border border-[#111111]/25 bg-white/75 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="addr-city"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#57524b]"
                    >
                      City
                    </label>
                    <input
                      id="addr-city"
                      required
                      value={newAddress.city}
                      onChange={(e) => setNewAddress((p) => ({ ...p, city: e.target.value }))}
                      className="mt-1 w-full border border-[#111111]/25 bg-white/75 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="addr-state"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#57524b]"
                    >
                      State
                    </label>
                    <input
                      id="addr-state"
                      required
                      value={newAddress.state}
                      onChange={(e) => setNewAddress((p) => ({ ...p, state: e.target.value }))}
                      className="mt-1 w-full border border-[#111111]/25 bg-white/75 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="addr-line1"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#57524b]"
                    >
                      Address Line 1
                    </label>
                    <input
                      id="addr-line1"
                      required
                      value={newAddress.line1}
                      onChange={(e) => setNewAddress((p) => ({ ...p, line1: e.target.value }))}
                      className="mt-1 w-full border border-[#111111]/25 bg-white/75 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="addr-line2"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#57524b]"
                    >
                      Address Line 2 (Optional)
                    </label>
                    <input
                      id="addr-line2"
                      value={newAddress.line2}
                      onChange={(e) => setNewAddress((p) => ({ ...p, line2: e.target.value }))}
                      className="mt-1 w-full border border-[#111111]/25 bg-white/75 px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingAddress}
                    className="border border-[#111111] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-[#f5f0e6] disabled:opacity-50 sm:col-span-2"
                  >
                    {savingAddress ? 'Saving Address...' : 'Save New Address'}
                  </button>
                </form>
              </section>

              <section className="border border-[#111111]/15 bg-[#ebe3d5]/60 p-6">
                <h2 className="text-xs font-medium uppercase tracking-[0.18em]">
                  2. Coupon &amp; Quote
                </h2>
                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <div className="flex-1">
                    <label
                      htmlFor="checkout-coupon"
                      className="block text-[11px] uppercase tracking-[0.14em] text-[#57524b]"
                    >
                      Coupon Code (Optional)
                    </label>
                    <input
                      id="checkout-coupon"
                      value={couponCode}
                      onChange={(e) => {
                        setCouponCode(e.target.value);
                        setQuote(null);
                      }}
                      className="mt-1 w-full border border-[#111111]/25 bg-white/75 px-3 py-2 text-xs uppercase"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={loadingQuote || cart.items.length === 0}
                    onClick={() => void handleCalculateQuote()}
                    className="bg-[#111111] px-5 py-2 text-xs uppercase tracking-[0.16em] text-[#f5f0e6] disabled:opacity-50"
                  >
                    {loadingQuote ? 'Calculating...' : 'Calculate Total'}
                  </button>
                </div>
              </section>

              <section className="border border-[#111111]/15 bg-[#ebe3d5]/60 p-6">
                <h2 className="text-xs font-medium uppercase tracking-[0.18em]">
                  3. Payment Method
                </h2>
                <div className="mt-4 space-y-2 text-xs">
                  <label className="flex cursor-pointer items-center gap-3 border border-[#111111]/15 bg-[#f3ede3] p-3">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={effectivePaymentMethod === 'online'}
                      onChange={() => setPaymentMethod('online')}
                    />
                    <span>Online Payment (UPI, Card, Netbanking via Razorpay)</span>
                  </label>
                  <label
                    className={`flex items-center gap-3 border border-[#111111]/15 bg-[#f3ede3] p-3 ${hasPreorderOrMixed ? 'opacity-50' : 'cursor-pointer'}`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      disabled={hasPreorderOrMixed}
                      checked={effectivePaymentMethod === 'cod'}
                      onChange={() => setPaymentMethod('cod')}
                    />
                    <span>
                      Cash on Delivery (₹0 extra COD fee · ₹499–₹5,000 on eligible ready-stock
                      orders
                      {hasPreorderOrMixed ? ' — unavailable for pre-order/mixed carts' : ''})
                    </span>
                  </label>
                </div>
              </section>
            </div>

            <aside className="border border-[#111111]/15 bg-[#ebe3d5] p-6 lg:col-span-5">
              <h2 className="text-xs font-medium uppercase tracking-[0.2em]">Order Summary</h2>
              <ul className="mt-4 divide-y divide-[#111111]/12 border-b border-[#111111]/15 pb-4 text-xs">
                {cart.items.map((item) => (
                  <li key={item.id} className="flex justify-between py-2">
                    <span>
                      {item.productTitle} × {item.qty}
                    </span>
                    <span className="font-medium">{formatInrFromPaise(item.lineTotalPaise)}</span>
                  </li>
                ))}
              </ul>

              {quote ? (
                <div className="mt-4 space-y-2 text-xs">
                  {quote.shipments.map((s, idx) => (
                    <div key={`${s.mode}-${idx}`} className="flex justify-between text-[#57524b]">
                      <span>
                        Shipment {idx + 1} ({s.mode === 'preorder' ? 'Pre-order' : 'Ready'})
                      </span>
                      <span>{formatInrFromPaise(s.shippingFeePaise)}</span>
                    </div>
                  ))}
                  {quote.totals.discountPaise > 0 ? (
                    <div className="flex justify-between text-[#1f6f43]">
                      <span>Coupon Discount</span>
                      <span>−{formatInrFromPaise(quote.totals.discountPaise)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-[#57524b]">
                    <span>Tax</span>
                    <span>{formatInrFromPaise(quote.totals.taxPaise)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#111111]/15 pt-3 text-base font-medium">
                    <span>Total</span>
                    <span>{formatInrFromPaise(quote.totals.totalPaise)}</span>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#57524b]">
                  Select an address and click &ldquo;Calculate Total&rdquo; to lock server-verified
                  shipping and totals.
                </p>
              )}

              <button
                type="button"
                disabled={!quote || placingOrder}
                onClick={() => void handlePlaceOrder()}
                className="mt-6 w-full bg-[#111111] px-5 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6] disabled:opacity-45"
              >
                {placingOrder ? 'Placing Order...' : 'Place Order →'}
              </button>
            </aside>
          </div>
        )}
      </main>
      <StorefrontFooter />
    </div>
  );
}
