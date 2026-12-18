import 'server-only';
import { AppError } from '@/lib/api-error';
import type { CartItemDto } from '@/modules/cart/cart.types';
import {
  requireVerifiedUser,
  type IdentityDependencies,
} from '@/modules/identity/identity.service';
import {
  resolveShippingRateForPin,
  type ShippingDependencies,
} from '@/modules/shipping/shipping.service';
import { prismaCheckoutRepository, type CheckoutRepository } from './checkout.repository';
import type {
  CheckoutQuoteDto,
  CouponRecord,
  CreateQuoteInput,
  QuoteShipmentDto,
  QuoteTotalsDto,
} from './checkout.types';

const QUOTE_TTL_MS = 15 * 60 * 1000;

export interface CheckoutDependencies {
  repository: CheckoutRepository;
  identityDeps?: IdentityDependencies;
  shippingDeps?: ShippingDependencies;
}

const defaultDeps: CheckoutDependencies = {
  repository: prismaCheckoutRepository,
};

/**
 * Splits cart items into separate ready and preorder shipments with per-shipment fees (P06 / T07).
 */
export function buildShipmentsAndTotals(params: {
  items: CartItemDto[];
  shippingFeePaise: number;
  coupon: CouponRecord | null;
  now?: Date;
}): { shipments: QuoteShipmentDto[]; totals: QuoteTotalsDto } {
  const { items, shippingFeePaise, coupon, now = new Date() } = params;

  const groups = new Map<string, QuoteShipmentDto>();
  for (const item of items) {
    const key = item.mode === 'ready' ? 'ready' : `preorder:${item.batchId ?? 'default'}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        mode: item.mode,
        batchId: item.batchId,
        dispatchDate: item.dispatchDate,
        shippingFeePaise,
        subtotalPaise: 0,
        items: [],
      };
      groups.set(key, group);
    }

    group.items.push({
      variantId: item.variantId,
      sku: item.sku,
      title: `${item.productTitle} — ${item.variantTitle}`,
      qty: item.qty,
      unitPricePaise: item.unitPricePaise,
      lineTotalPaise: item.lineTotalPaise,
    });
    group.subtotalPaise += item.lineTotalPaise;
  }

  const shipments = Array.from(groups.values());
  const subtotalPaise = shipments.reduce((sum, s) => sum + s.subtotalPaise, 0);
  const shippingPaise = shipments.reduce((sum, s) => sum + s.shippingFeePaise, 0);

  let discountPaise = 0;
  if (coupon) {
    if (
      !coupon.isActive ||
      coupon.validFrom > now ||
      (coupon.validUntil && coupon.validUntil <= now)
    ) {
      throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Coupon is inactive or expired.');
    }
    if (coupon.maxRedemptions !== null && coupon.usedCount >= coupon.maxRedemptions) {
      throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Coupon redemption limit reached.');
    }
    if (subtotalPaise < coupon.minSubtotalPaise) {
      throw new AppError(
        422,
        'UNPROCESSABLE_ENTITY',
        'Cart subtotal does not meet coupon minimum.',
      );
    }

    if (coupon.discountType === 'percentage_bps') {
      discountPaise = Math.floor((subtotalPaise * coupon.discountValue) / 10_000);
      if (coupon.maxDiscountPaise !== null) {
        discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
      }
    } else {
      discountPaise = coupon.discountValue;
    }
    discountPaise = Math.min(discountPaise, subtotalPaise);
  }

  // Tax remains 0 placeholder pending B04 GST advice (PRD.md).
  const taxPaise = 0;
  const totalPaise = Math.max(0, subtotalPaise - discountPaise) + shippingPaise + taxPaise;

  return {
    shipments,
    totals: {
      subtotalPaise,
      discountPaise,
      shippingPaise,
      taxPaise,
      totalPaise,
    },
  };
}

/**
 * Computes and persists a server-side checkout quote bound to user, cart, address, and expiry (S05 / S06).
 */
export async function createCheckoutQuote(
  input: CreateQuoteInput,
  deps: CheckoutDependencies = defaultDeps,
): Promise<CheckoutQuoteDto> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  const snapshot = await deps.repository.loadQuoteInputs(auth.userId, input.addressId);
  if (!snapshot) {
    throw new AppError(404, 'NOT_FOUND', 'Address not found.');
  }
  if (snapshot.countryCode !== 'IN') {
    throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Only domestic Indian shipping is supported.');
  }
  if (!snapshot.cartId || snapshot.items.length === 0) {
    throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Cart is empty.');
  }

  for (const item of snapshot.items) {
    if (item.productStatus !== 'published') {
      throw new AppError(
        422,
        'UNPROCESSABLE_ENTITY',
        `Product ${item.sku} is no longer available.`,
      );
    }
    if (item.mode === 'preorder' && item.batchIsActive !== true) {
      throw new AppError(
        422,
        'UNPROCESSABLE_ENTITY',
        `Pre-order batch for ${item.sku} is inactive.`,
      );
    }
    if (item.availableUnits < item.qty) {
      throw new AppError(409, 'CONFLICT', `Insufficient stock available for ${item.sku}.`);
    }
  }

  for (const item of snapshot.items) {
    if (item.productStatus !== 'published') {
      throw new AppError(
        422,
        'UNPROCESSABLE_ENTITY',
        `Product ${item.sku} is no longer available.`,
      );
    }
    if (item.mode === 'preorder' && item.batchIsActive !== true) {
      throw new AppError(
        422,
        'UNPROCESSABLE_ENTITY',
        `Pre-order batch for ${item.sku} is inactive.`,
      );
    }
    if (item.availableUnits < item.qty) {
      throw new AppError(409, 'CONFLICT', `Insufficient stock available for ${item.sku}.`);
    }
  }

  const now = new Date();
  const shippingRate = await resolveShippingRateForPin(snapshot.postalCode, deps.shippingDeps, now);

  let coupon: CouponRecord | null = null;
  if (input.couponCode) {
    coupon = await deps.repository.findCouponByCode(input.couponCode);
    if (!coupon) {
      throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Invalid coupon code.');
    }
  }

  const { shipments, totals } = buildShipmentsAndTotals({
    items: snapshot.items,
    shippingFeePaise: shippingRate.feePaise,
    coupon,
    now,
  });

  const expiresAt = new Date(now.getTime() + QUOTE_TTL_MS);
  return deps.repository.saveQuote({
    userId: auth.userId,
    cartId: snapshot.cartId,
    addressId: snapshot.addressId,
    couponCode: coupon?.code ?? null,
    shipments,
    totals,
    expiresAt,
  });
}
