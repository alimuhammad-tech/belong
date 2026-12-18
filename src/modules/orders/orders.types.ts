import { z } from 'zod';
import type { FulfilmentMode } from '@/modules/cart/cart.types';

export type PaymentMethod = 'online' | 'cod';
export type OrderStatus =
  'pending_payment' | 'confirmed' | 'partially_fulfilled' | 'fulfilled' | 'cancelled' | 'exception';

export const createOrderSchema = z.object({
  quoteId: z.uuid(),
  paymentMethod: z.enum(['online', 'cod']),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export interface OrderItemDto {
  id: string;
  variantId: string;
  sku: string;
  title: string;
  unitPricePaise: number;
  discountPaise: number;
  taxPaise: number;
  qty: number;
  cancelledQty: number;
}

export interface ShipmentDto {
  id: string;
  mode: FulfilmentMode;
  batchId: string | null;
  feePaise: number;
  status: string;
  courier: string | null;
  trackingNumber: string | null;
}

export interface PaymentSummaryDto {
  status: string;
  capturedAmountPaise: number;
  currency: string;
  capturedAt: string;
}

export interface OrderDto {
  id: string;
  orderNumber: string;
  currency: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
  addressSnapshot: Record<string, string | null>;
  items: OrderItemDto[];
  shipments: ShipmentDto[];
  paymentSummary: PaymentSummaryDto | null;
  paymentInitiation?: {
    provider: 'razorpay';
    providerOrderId: string;
    amountPaise: number;
    currency: string;
  };
  createdAt: string;
}

export interface PaginatedOrdersDto {
  items: OrderDto[];
  nextCursor: string | null;
}
