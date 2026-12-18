import { z } from 'zod';

export type FulfilmentMode = 'ready' | 'preorder';

export type CartOwner = { kind: 'user'; userId: string } | { kind: 'guest'; guestToken: string };

export const addCartItemSchema = z
  .object({
    variantId: z.uuid(),
    qty: z.number().int().min(1).max(20),
    mode: z.enum(['ready', 'preorder']),
    batchId: z.uuid().nullable().optional().default(null),
  })
  .refine((v) => (v.mode === 'preorder' ? v.batchId !== null : v.batchId === null), {
    message: 'batchId is required for preorder mode and must be omitted for ready mode.',
  });

export const updateCartItemSchema = z.object({
  qty: z.number().int().min(1).max(20),
});

export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;

export interface CartItemDto {
  id: string;
  variantId: string;
  sku: string;
  productId: string;
  productTitle: string;
  variantTitle: string;
  mode: FulfilmentMode;
  batchId: string | null;
  dispatchDate: string | null;
  qty: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

export interface CartDto {
  id: string;
  items: CartItemDto[];
  estimatedSubtotalPaise: number;
}
