import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { getDb } from '@/lib/db';
import { prismaFulfilmentRepository } from './fulfilment.repository';
import { prismaOrdersRepository } from './orders.repository';

const hasLiveDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasLiveDb)('E06 Fulfilment & Cancellation PostgreSQL race (T11, B02, T12)', () => {
  it('resolves concurrent cancel vs dispatch race cleanly with zero double-release', async () => {
    const db = getDb();
    const userId = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    const prodId = crypto.randomUUID();
    const varId = crypto.randomUUID();
    const zoneId = crypto.randomUUID();
    const addrId = crypto.randomUUID();
    const cartId = crypto.randomUUID();

    try {
      await db.profile.create({ data: { id: userId, role: 'customer' } });
      await db.address.create({
        data: {
          id: addrId,
          userId,
          recipientName: 'E06 Tester',
          line1: '100 Test St',
          city: 'Bengaluru',
          state: 'KA',
          postalCode: '561001',
          countryCode: 'IN',
        },
      });
      await db.shippingZone.create({
        data: {
          id: zoneId,
          code: `E06-ZONE-${Date.now()}`,
          name: 'E06 Dev Zone',
          pinPrefixes: ['561'],
          isServiceable: true,
          rates: {
            create: {
              feePaise: BigInt(10_000),
              effectiveFrom: new Date('2025-01-01T00:00:00.000Z'),
              isActive: true,
            },
          },
        },
      });
      await db.product.create({
        data: {
          id: prodId,
          slug: `e06-bag-${Date.now()}`,
          title: 'E06 Bag',
          description: 'Synthetic',
          status: 'published',
        },
      });
      const sku = `SYN-E06-${Date.now()}`;
      await db.variant.create({
        data: { id: varId, productId: prodId, sku, title: 'Black', pricePaise: BigInt(100_000) },
      });
      await db.inventory.create({
        data: { variantId: varId, onHand: 5, reserved: 0, allocated: 0 },
      });
      await db.cart.create({
        data: {
          id: cartId,
          userId,
          items: { create: { variantId: varId, fulfilmentMode: 'ready', qty: 2 } },
        },
      });
      const quote = await db.checkoutQuote.create({
        data: {
          userId,
          cartId,
          addressId: addrId,
          shipmentsSnapshot: [
            {
              mode: 'ready',
              batchId: null,
              dispatchDate: null,
              shippingFeePaise: 10_000,
              subtotalPaise: 200_000,
              items: [
                {
                  variantId: varId,
                  sku,
                  title: 'E06 Bag — Black',
                  qty: 2,
                  unitPricePaise: 100_000,
                  lineTotalPaise: 200_000,
                },
              ],
            },
          ],
          subtotalPaise: BigInt(200_000),
          discountPaise: BigInt(0),
          shippingPaise: BigInt(10_000),
          taxPaise: BigInt(0),
          totalPaise: BigInt(210_000),
          expiresAt: new Date(Date.now() + 600_000),
        },
      });

      const order = await prismaOrdersRepository.createOrderFromQuote({
        userId,
        input: { quoteId: quote.id, paymentMethod: 'cod' },
        idempotencyKey: `e06-cod-${Date.now()}`,
        requestHash: 'hash-e06',
      });

      const orderItemId = order.items[0]!.id;
      const shipmentId = order.shipments[0]!.id;

      // Race customer cancel vs admin dispatch (T11)
      const raceResults = await Promise.allSettled([
        prismaFulfilmentRepository.cancelOrderItems({
          userId,
          orderId: order.id,
          input: { reason: 'Customer cancel', items: [{ orderItemId, qty: 2 }] },
          idempotencyKey: 'race-cancel-key',
          requestHash: 'hash-race-cancel',
        }),
        prismaFulfilmentRepository.transitionShipment({
          shipmentId,
          input: { targetStatus: 'dispatched', courier: 'BlueDart', trackingNumber: 'BD999' },
          actorId: adminId,
          actorRole: 'admin',
        }),
      ]);

      expect(raceResults.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(raceResults.filter((r) => r.status === 'rejected')).toHaveLength(1);

      const invAfter = await db.inventory.findUniqueOrThrow({ where: { variantId: varId } });
      expect(invAfter.allocated).toBe(0);
      expect([3, 5]).toContain(invAfter.onHand);
    } finally {
      await db.statusHistory.deleteMany({ where: { actorId: { in: [userId, adminId] } } });
      await db.refund.deleteMany({ where: { order: { userId } } });
      await db.codRemittance.deleteMany({ where: { order: { userId } } });
      await db.shipmentItem.deleteMany({ where: { shipment: { order: { userId } } } });
      await db.shipment.deleteMany({ where: { order: { userId } } });
      await db.orderItem.deleteMany({ where: { order: { userId } } });
      await db.order.deleteMany({ where: { userId } });
      await db.checkoutQuote.deleteMany({ where: { userId } });
      await db.cartItem.deleteMany({ where: { cartId } });
      await db.cart.deleteMany({ where: { id: cartId } });
      await db.reservation.deleteMany({ where: { variantId: varId } });
      await db.stockMovement.deleteMany({ where: { variantId: varId } });
      await db.inventory.deleteMany({ where: { variantId: varId } });
      await db.variant.deleteMany({ where: { id: varId } });
      await db.product.deleteMany({ where: { id: prodId } });
      await db.shippingRate.deleteMany({ where: { zoneId } });
      await db.shippingZone.deleteMany({ where: { id: zoneId } });
      await db.address.deleteMany({ where: { id: addrId } });
      await db.profile.deleteMany({ where: { id: userId } });
    }
  }, 60_000);
});
