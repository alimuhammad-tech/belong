'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { CartDto } from '@/modules/cart/cart.types';

interface AddToCartParams {
  variantId: string;
  qty: number;
  mode: 'ready' | 'preorder';
  batchId?: string | null;
}

interface CartContextValue {
  cart: CartDto;
  itemCount: number;
  loading: boolean;
  error: string | null;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  refreshCart: () => Promise<void>;
  addItem: (params: AddToCartParams) => Promise<boolean>;
  updateQty: (itemId: string, qty: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
}

const emptyCart: CartDto = {
  id: '',
  items: [],
  estimatedSubtotalPaise: 0,
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartDto>(emptyCart);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const refreshCart = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/cart', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { cart?: CartDto };
      if (data.cart) {
        setCart(data.cart);
      }
    } catch {
      // Ignore silent background cart hydration errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/cart', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { cart?: CartDto } | null) => {
        if (active && data?.cart) {
          setCart(data.cart);
        }
      })
      .catch(() => {
        // Ignore silent background cart hydration errors
      });
    return () => {
      active = false;
    };
  }, []);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

  const addItem = useCallback(async (params: AddToCartParams): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variantId: params.variantId,
          qty: params.qty,
          mode: params.mode,
          batchId: params.batchId ?? null,
        }),
      });
      const data = (await res.json()) as { cart?: CartDto; error?: { message?: string } };
      if (!res.ok) {
        setError(data.error?.message ?? 'Unable to add item to bag.');
        return false;
      }
      if (data.cart) {
        setCart(data.cart);
      }
      setIsDrawerOpen(true);
      return true;
    } catch {
      setError('Network error while adding item to bag.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const updateQty = useCallback(async (itemId: string, qty: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/cart/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qty }),
      });
      const data = (await res.json()) as { cart?: CartDto; error?: { message?: string } };
      if (!res.ok) {
        setError(data.error?.message ?? 'Unable to update quantity.');
        return;
      }
      if (data.cart) {
        setCart(data.cart);
      }
    } catch {
      setError('Network error while updating bag.');
    } finally {
      setLoading(false);
    }
  }, []);

  const removeItem = useCallback(async (itemId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/cart/items/${itemId}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { cart?: CartDto; error?: { message?: string } };
      if (!res.ok) {
        setError(data.error?.message ?? 'Unable to remove item.');
        return;
      }
      if (data.cart) {
        setCart(data.cart);
      }
    } catch {
      setError('Network error while removing item.');
    } finally {
      setLoading(false);
    }
  }, []);

  const itemCount = useMemo(
    () => cart.items.reduce((sum, item) => sum + item.qty, 0),
    [cart.items],
  );

  const value = useMemo(
    () => ({
      cart,
      itemCount,
      loading,
      error,
      isDrawerOpen,
      openDrawer,
      closeDrawer,
      refreshCart,
      addItem,
      updateQty,
      removeItem,
    }),
    [
      cart,
      itemCount,
      loading,
      error,
      isDrawerOpen,
      openDrawer,
      closeDrawer,
      refreshCart,
      addItem,
      updateQty,
      removeItem,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}
