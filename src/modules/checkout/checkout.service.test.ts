import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  getDb: vi.fn(),
}));

import type { IdentityDependencies } from '@/modules/identity/identity.service';
import type { ShippingDependencies } from '@/modules/shipping/shipping.service';
import type { CheckoutRepository } from './checkout.repository';
import {
  buildShipmentsAndTotals,
  createCheckoutQuote,
  type CheckoutDependencies,
} from './checkout.service';
import type { CouponRecord, QuoteCartItemWithAvailability } from './checkout.types';

function createTestItems(): QuoteCartItemWithAvailability[] {
  return [
    {
      id: 'ci-1',
      variantId: '11111111-1111-4111-8111-111111111111',
      sku: 'SYN-RDY-01',
      productId: 'p-1',
      productTitle: 'Synthetic Entry Bag',
      variantTitle: 'Black',
      mode: 'ready',
      batchId: null,
      dispatchDate: null,
      qty: 1,
      unitPricePaise: 250_000,
      lineTotalPaise: 250_000,
      productStatus: 'published',
      batchIsActive: null,
      availableUnits: 5,
    },
    {
      id: 'ci-2',
      variantId: '22222222-2222-4222-8222-222222222222',
      sku: 'SYN-PRE-01',
      productId: 'p-2',
      productTitle: 'Synthetic Core Bag',
      variantTitle: 'Ivory',
      mode: 'preorder',
      batchId: '33333333-3333-4333-8333-333333333333',
      dispatchDate: '2028-02-01T00:00:00.000Z',
      qty: 2,
      unitPricePaise: 300_000,
      lineTotalPaise: 600_000,
      productStatus: 'published',
      batchIsActive: true,
      availableUnits: 5,
    },
  ];
}

function createCheckoutTestDeps(options: {
  postalCode?: string;
  countryCode?: string;
  serviceable?: boolean;
  coupon?: CouponRecord | null;
  verified?: boolean;
  items?: QuoteCartItemWithAvailability[];
}): CheckoutDependencies {
  const identityDeps: IdentityDependencies = {
    getSessionUser: async () => ({
      userId: 'user-1',
      emailVerified: options.verified ?? true,
      aal: 'aal1',
    }),
    repository: {
      async findOrCreateCustomerProfile(userId) {
        return { id: userId, role: 'customer' };
      },
      async listAddressesByUser() {
        return [];
      },
      async createAddressForUser() {
        throw new Error('not used');
      },
      async deleteAddressForUser() {
        return false;
      },
      async createAuditLog() {},
      async listRecentAuditLogs() {
        return { items: [], nextCursor: null };
      },
    },
  };

  const shippingDeps: ShippingDependencies = {
    repository: {
      async findActiveRateForPin() {
        if (options.serviceable === false) {
          return null;
        }
        return { zoneCode: 'IN-METRO', zoneName: 'Metro Dev Zone', feePaise: 15_000 };
      },
    },
  };

  const repository: CheckoutRepository = {
    async loadQuoteInputs(userId, addressId) {
      return {
        userId,
        cartId: 'cart-1',
        addressId,
        postalCode: options.postalCode ?? '560001',
        countryCode: options.countryCode ?? 'IN',
        items: options.items ?? createTestItems(),
      };
    },
    async findCouponByCode() {
      return options.coupon ?? null;
    },
    async saveQuote({ couponCode, shipments, totals, expiresAt }) {
      return {
        quoteId: 'quote-1',
        expiresAt: expiresAt.toISOString(),
        couponCode,
        shipments,
        totals,
      };
    },
  };

  return { repository, identityDeps, shippingDeps };
}

describe('Checkout Quote T06–T07', () => {
  it('T07: splits mixed cart (ready + preorder) into two shipments with two disclosed shipping fees', async () => {
    const deps = createCheckoutTestDeps({});
    const quote = await createCheckoutQuote(
      { addressId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
      deps,
    );

    expect(quote.shipments).toHaveLength(2);
    expect(quote.shipments[0]?.mode).toBe('ready');
    expect(quote.shipments[0]?.shippingFeePaise).toBe(15_000);
    expect(quote.shipments[1]?.mode).toBe('preorder');
    expect(quote.shipments[1]?.shippingFeePaise).toBe(15_000);
    expect(quote.totals.subtotalPaise).toBe(850_000);
    expect(quote.totals.shippingPaise).toBe(30_000);
    expect(quote.totals.totalPaise).toBe(880_000);
  });

  it('T06: rejects unserviceable PIN codes and non-IN addresses with 422 UNPROCESSABLE_ENTITY', async () => {
    const depsPin = createCheckoutTestDeps({ serviceable: false, postalCode: '999999' });
    await expect(
      createCheckoutQuote({ addressId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, depsPin),
    ).rejects.toMatchObject({ status: 422, code: 'UNPROCESSABLE_ENTITY' });

    const depsIntl = createCheckoutTestDeps({ countryCode: 'US' });
    await expect(
      createCheckoutQuote({ addressId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, depsIntl),
    ).rejects.toMatchObject({ status: 422, code: 'UNPROCESSABLE_ENTITY' });
  });

  it('T06: revalidates published status and stock availability at quote time', async () => {
    const itemsArchived = createTestItems();
    itemsArchived[0]!.productStatus = 'archived';
    await expect(
      createCheckoutQuote(
        { addressId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
        createCheckoutTestDeps({ items: itemsArchived }),
      ),
    ).rejects.toMatchObject({ status: 422, code: 'UNPROCESSABLE_ENTITY' });

    const itemsOos = createTestItems();
    itemsOos[0]!.availableUnits = 0;
    await expect(
      createCheckoutQuote(
        { addressId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
        createCheckoutTestDeps({ items: itemsOos }),
      ),
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });
  });

  it('T06: rejects expired, exhausted, and below-minimum coupons; caps valid percentage discounts', () => {
    const items = createTestItems();
    const baseCoupon: CouponRecord = {
      id: 'c-1',
      code: 'OLD10',
      discountType: 'percentage_bps',
      discountValue: 1000,
      minSubtotalPaise: 0,
      maxDiscountPaise: null,
      maxRedemptions: null,
      usedCount: 0,
      validFrom: new Date('2020-01-01T00:00:00.000Z'),
      validUntil: new Date('2021-01-01T00:00:00.000Z'),
      isActive: true,
    };

    expect(() =>
      buildShipmentsAndTotals({ items, shippingFeePaise: 15_000, coupon: baseCoupon }),
    ).toThrow(/expired/i);

    const exhaustedCoupon: CouponRecord = {
      ...baseCoupon,
      validUntil: new Date('2030-01-01T00:00:00.000Z'),
      maxRedemptions: 5,
      usedCount: 5,
    };
    expect(() =>
      buildShipmentsAndTotals({ items, shippingFeePaise: 15_000, coupon: exhaustedCoupon }),
    ).toThrow(/limit/i);

    const minSubtotalCoupon: CouponRecord = {
      ...baseCoupon,
      validUntil: new Date('2030-01-01T00:00:00.000Z'),
      minSubtotalPaise: 1_000_000,
    };
    expect(() =>
      buildShipmentsAndTotals({ items, shippingFeePaise: 15_000, coupon: minSubtotalCoupon }),
    ).toThrow(/minimum/i);

    const validCoupon: CouponRecord = {
      ...baseCoupon,
      code: 'SAVE10',
      validUntil: new Date('2030-01-01T00:00:00.000Z'),
      maxDiscountPaise: 50_000,
    };
    const result = buildShipmentsAndTotals({
      items,
      shippingFeePaise: 15_000,
      coupon: validCoupon,
    });
    expect(result.totals.discountPaise).toBe(50_000);
    expect(result.totals.totalPaise).toBe(850_000 - 50_000 + 30_000);
  });

  it('S01: rejects unverified user at checkout quote', async () => {
    const deps = createCheckoutTestDeps({ verified: false });
    await expect(
      createCheckoutQuote({ addressId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, deps),
    ).rejects.toMatchObject({
      status: 403,
      code: 'EMAIL_UNVERIFIED',
    });
  });
});
