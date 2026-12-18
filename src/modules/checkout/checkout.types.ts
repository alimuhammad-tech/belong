import { z } from 'zod';
import type { CartItemDto, FulfilmentMode } from '@/modules/cart/cart.types';
import type { ProductStatus } from '@/modules/catalogue/catalogue.types';

export const createQuoteSchema = z.object({
  addressId: z.uuid(),
  couponCode: z.string().trim().min(2).max(40).optional(),
});

export type CreateQuoteInput = z.infer<typeof createQuoteSchema>;

export interface QuoteShipmentItemDto {
  variantId: string;
  sku: string;
  title: string;
  qty: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

export interface QuoteShipmentDto {
  mode: FulfilmentMode;
  batchId: string | null;
  dispatchDate: string | null;
  shippingFeePaise: number;
  subtotalPaise: number;
  items: QuoteShipmentItemDto[];
}

export interface QuoteTotalsDto {
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
}

export interface CheckoutQuoteDto {
  quoteId: string;
  expiresAt: string;
  couponCode: string | null;
  shipments: QuoteShipmentDto[];
  totals: QuoteTotalsDto;
}

export interface CouponRecord {
  id: string;
  code: string;
  discountType: 'percentage_bps' | 'fixed_paise';
  discountValue: number;
  minSubtotalPaise: number;
  maxDiscountPaise: number | null;
  maxRedemptions: number | null;
  usedCount: number;
  validFrom: Date;
  validUntil: Date | null;
  isActive: boolean;
}

export interface QuoteCartItemWithAvailability extends CartItemDto {
  productStatus: ProductStatus;
  batchIsActive: boolean | null;
  availableUnits: number;
}

export interface QuoteInputsSnapshot {
  userId: string;
  cartId: string;
  addressId: string;
  postalCode: string;
  countryCode: string;
  items: QuoteCartItemWithAvailability[];
}
