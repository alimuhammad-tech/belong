import 'server-only';
import { Prisma } from '@/generated/prisma/client';
import { getDb } from '@/lib/db';
import type {
  CheckoutQuoteDto,
  CouponRecord,
  QuoteInputsSnapshot,
  QuoteShipmentDto,
  QuoteTotalsDto,
} from './checkout.types';

export interface CheckoutRepository {
  loadQuoteInputs(userId: string, addressId: string): Promise<QuoteInputsSnapshot | null>;
  findCouponByCode(code: string): Promise<CouponRecord | null>;
  saveQuote(params: {
    userId: string;
    cartId: string;
    addressId: string;
    couponCode: string | null;
    shipments: QuoteShipmentDto[];
    totals: QuoteTotalsDto;
    expiresAt: Date;
  }): Promise<CheckoutQuoteDto>;
}

export const prismaCheckoutRepository: CheckoutRepository = {
  async loadQuoteInputs(userId, addressId) {
    const db = getDb();
    const address = await db.address.findFirst({
      where: { id: addressId, userId },
      select: { id: true, postalCode: true, countryCode: true },
    });
    if (!address) {
      return null;
    }

    const cart = await db.cart.findUnique({
      where: { userId },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
          include: {
            variant: { include: { product: true, inventory: true } },
            batch: true,
          },
        },
      },
    });
    if (!cart) {
      return {
        userId,
        cartId: '',
        addressId: address.id,
        postalCode: address.postalCode,
        countryCode: address.countryCode,
        items: [],
      };
    }

    return {
      userId,
      cartId: cart.id,
      addressId: address.id,
      postalCode: address.postalCode,
      countryCode: address.countryCode,
      items: cart.items.map((row) => {
        const unitPricePaise = Number(row.variant.pricePaise);
        const readyAvailable = row.variant.inventory
          ? row.variant.inventory.onHand -
            row.variant.inventory.reserved -
            row.variant.inventory.allocated
          : 0;
        const batchAvailable = row.batch
          ? row.batch.capacity - row.batch.reserved - row.batch.allocated
          : 0;

        return {
          id: row.id,
          variantId: row.variantId,
          sku: row.variant.sku,
          productId: row.variant.productId,
          productTitle: row.variant.product.title,
          variantTitle: row.variant.title,
          mode: row.fulfilmentMode,
          batchId: row.batchId,
          dispatchDate: row.batch ? row.batch.dispatchDate.toISOString() : null,
          qty: row.qty,
          unitPricePaise,
          lineTotalPaise: unitPricePaise * row.qty,
          productStatus: row.variant.product.status,
          batchIsActive: row.batch ? row.batch.isActive : null,
          availableUnits: row.fulfilmentMode === 'ready' ? readyAvailable : batchAvailable,
        };
      }),
    };
  },

  async findCouponByCode(code) {
    const db = getDb();
    const coupon = await db.coupon.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        _count: {
          select: {
            redemptions: {
              where: { state: { in: ['reserved', 'confirmed'] } },
            },
          },
        },
      },
    });
    if (!coupon) {
      return null;
    }

    return {
      id: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: Number(coupon.discountValue),
      minSubtotalPaise: Number(coupon.minSubtotalPaise),
      maxDiscountPaise: coupon.maxDiscountPaise !== null ? Number(coupon.maxDiscountPaise) : null,
      maxRedemptions: coupon.maxRedemptions,
      usedCount: coupon._count.redemptions,
      validFrom: coupon.validFrom,
      validUntil: coupon.validUntil,
      isActive: coupon.isActive,
    };
  },

  async saveQuote({ userId, cartId, addressId, couponCode, shipments, totals, expiresAt }) {
    const db = getDb();
    const row = await db.checkoutQuote.create({
      data: {
        userId,
        cartId,
        addressId,
        couponCode,
        shipmentsSnapshot: shipments as unknown as Prisma.InputJsonValue,
        subtotalPaise: BigInt(totals.subtotalPaise),
        discountPaise: BigInt(totals.discountPaise),
        shippingPaise: BigInt(totals.shippingPaise),
        taxPaise: BigInt(totals.taxPaise),
        totalPaise: BigInt(totals.totalPaise),
        expiresAt,
      },
    });

    return {
      quoteId: row.id,
      expiresAt: row.expiresAt.toISOString(),
      couponCode: row.couponCode,
      shipments,
      totals,
    };
  },
};
