import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { getDb } from '@/lib/db';
import { prismaPaymentsRepository } from '@/modules/payments/payments.repository';
import { prismaOrdersRepository } from './orders.repository';

const hasLiveDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasLiveDb)(
  'E05 Orders & Payments PostgreSQL integration (T03, B01, T09, T10, T12)',
  () => {
    it('verifies COD remittance, historical snapshot immutability, B01 COD block, T09 idempotency, and T10 zero partial leak', async () => {
      const db = getDb();
      const userId = 'e0500000-0000-4000-8000-000000000001';
      const prodId = 'e0500000-0000-4000-8000-000000000002';
      const var1Id = 'e0500000-0000-4000-8000-000000000003';
      const var2Id = 'e0500000-0000-4000-8000-000000000004';
      const batchId = 'e0500000-0000-4000-8000-000000000005';
      const zoneId = 'e0500000-0000-4000-8000-000000000006';
      const addrId = 'e0500000-0000-4000-8000-000000000007';
      const cartId = 'e0500000-0000-4000-8000-000000000008';

      try {
        await db.profile.create({ data: { id: userId, role: 'customer' } });
        await db.address.create({
          data: {
            id: addrId,
            userId,
            recipientName: 'E05 Tester',
            line1: '100 Test St',
            city: 'Bengaluru',
            state: 'KA',
            postalCode: '560001',
            countryCode: 'IN',
          },
        });
        await db.shippingZone.create({
          data: {
            id: zoneId,
            code: `E05-ZONE-${Date.now()}`,
            name: 'E05 Dev Zone',
            pinPrefixes: ['560'],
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
            slug: `e05-bag-${Date.now()}`,
            title: 'E05 Integration Bag',
            description: 'Synthetic',
            status: 'published',
          },
        });
        await db.variant.createMany({
          data: [
            {
              id: var1Id,
              productId: prodId,
              sku: `SYN-E05-1-${Date.now()}`,
              title: 'Black',
              pricePaise: BigInt(100_000),
            },
            {
              id: var2Id,
              productId: prodId,
              sku: `SYN-E05-2-${Date.now()}`,
              title: 'Ivory',
              pricePaise: BigInt(200_000),
            },
          ],
        });
        await db.inventory.createMany({
          data: [
            { variantId: var1Id, onHand: 5, reserved: 0, allocated: 0 },
            { variantId: var2Id, onHand: 2, reserved: 0, allocated: 0 },
          ],
        });
        await db.preorderBatch.create({
          data: {
            id: batchId,
            variantId: var2Id,
            capacity: 5,
            dispatchDate: new Date('2028-01-01T00:00:00.000Z'),
            isActive: true,
          },
        });

        // 1. COD ready-stock order (T12 + T03 snapshot immutability)
        await db.cart.create({
          data: {
            id: cartId,
            userId,
            items: {
              create: { variantId: var1Id, fulfilmentMode: 'ready', qty: 1 },
            },
          },
        });
        const codQuote = await db.checkoutQuote.create({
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
                subtotalPaise: 100_000,
                items: [
                  {
                    variantId: var1Id,
                    sku: (await db.variant.findUniqueOrThrow({ where: { id: var1Id } })).sku,
                    title: 'E05 Integration Bag — Black',
                    qty: 1,
                    unitPricePaise: 100_000,
                    lineTotalPaise: 100_000,
                  },
                ],
              },
            ],
            subtotalPaise: BigInt(100_000),
            discountPaise: BigInt(0),
            shippingPaise: BigInt(10_000),
            taxPaise: BigInt(0),
            totalPaise: BigInt(110_000),
            expiresAt: new Date(Date.now() + 600_000),
          },
        });

        const codOrder = await prismaOrdersRepository.createOrderFromQuote({
          userId,
          input: { quoteId: codQuote.id, paymentMethod: 'cod' },
          idempotencyKey: `e05-cod-${Date.now()}`,
          requestHash: 'hash-cod',
        });
        expect(codOrder.status).toBe('confirmed');
        expect(codOrder.totalPaise).toBe(110_000); // Zero COD surcharge (T12)
        const codRemittance = await db.codRemittance.findFirst({ where: { orderId: codOrder.id } });
        expect(Number(codRemittance?.expectedAmountPaise)).toBe(110_000);

        // Edit variant price and confirm historical OrderItem snapshot is unchanged (T03)
        await db.variant.update({ where: { id: var1Id }, data: { pricePaise: BigInt(150_000) } });
        const fetchedOrder = await prismaOrdersRepository.findOrderByIdForUser(userId, codOrder.id);
        expect(fetchedOrder?.items[0]?.unitPricePaise).toBe(100_000);

        // 2. Mixed cart rejects COD (B01 / S07) and succeeds online + T09 idempotency
        await db.cartItem.createMany({
          data: [
            { cartId, variantId: var1Id, fulfilmentMode: 'ready', qty: 1 },
            { cartId, variantId: var2Id, fulfilmentMode: 'preorder', batchId, qty: 1 },
          ],
        });
        const v1 = await db.variant.findUniqueOrThrow({ where: { id: var1Id } });
        const v2 = await db.variant.findUniqueOrThrow({ where: { id: var2Id } });
        const mixedQuote = await db.checkoutQuote.create({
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
                subtotalPaise: 150_000,
                items: [
                  {
                    variantId: var1Id,
                    sku: v1.sku,
                    title: 'E05 Integration Bag — Black',
                    qty: 1,
                    unitPricePaise: 150_000,
                    lineTotalPaise: 150_000,
                  },
                ],
              },
              {
                mode: 'preorder',
                batchId,
                dispatchDate: '2028-01-01T00:00:00.000Z',
                shippingFeePaise: 10_000,
                subtotalPaise: 200_000,
                items: [
                  {
                    variantId: var2Id,
                    sku: v2.sku,
                    title: 'E05 Integration Bag — Ivory',
                    qty: 1,
                    unitPricePaise: 200_000,
                    lineTotalPaise: 200_000,
                  },
                ],
              },
            ],
            subtotalPaise: BigInt(350_000),
            discountPaise: BigInt(0),
            shippingPaise: BigInt(20_000),
            taxPaise: BigInt(0),
            totalPaise: BigInt(370_000),
            expiresAt: new Date(Date.now() + 600_000),
          },
        });

        await expect(
          prismaOrdersRepository.createOrderFromQuote({
            userId,
            input: { quoteId: mixedQuote.id, paymentMethod: 'cod' },
            idempotencyKey: `e05-mixed-cod-${Date.now()}`,
            requestHash: 'hash-mixed-cod',
          }),
        ).rejects.toMatchObject({ status: 422, code: 'UNPROCESSABLE_ENTITY' });

        const onlineOrder = await prismaOrdersRepository.createOrderFromQuote({
          userId,
          input: { quoteId: mixedQuote.id, paymentMethod: 'online' },
          idempotencyKey: `e05-mixed-online-${Date.now()}`,
          requestHash: 'hash-mixed-online',
        });
        const withAttempt = await prismaOrdersRepository.attachPaymentAttempt({
          orderId: onlineOrder.id,
          providerOrderId: `order_rzp_it_${Date.now()}`,
          amountPaise: onlineOrder.totalPaise,
        });

        const rzpOrderId = withAttempt.paymentInitiation!.providerOrderId;
        const rzpPayId = `pay_rzp_it_${Date.now()}`;
        const [cap1, cap2] = await Promise.all([
          prismaPaymentsRepository.recordCapturedPayment({
            providerOrderId: rzpOrderId,
            providerPaymentId: rzpPayId,
            amountPaise: 370_000,
            currency: 'INR',
          }),
          prismaPaymentsRepository.recordCapturedPayment({
            providerOrderId: rzpOrderId,
            providerPaymentId: rzpPayId,
            amountPaise: 370_000,
            currency: 'INR',
          }),
        ]);
        expect([cap1.paymentStatus, cap2.paymentStatus].sort()).toEqual([
          'already_captured',
          'captured',
        ]);

        // 3. T10 multi-item late capture with item 2 exhausted -> zero partial allocation leak
        const inv1Before = await db.inventory.findUniqueOrThrow({ where: { variantId: var1Id } });
        await db.cartItem.createMany({
          data: [
            { cartId, variantId: var1Id, fulfilmentMode: 'ready', qty: 1 },
            { cartId, variantId: var2Id, fulfilmentMode: 'ready', qty: 2 },
          ],
        });
        const lateQuote = await db.checkoutQuote.create({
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
                subtotalPaise: 550_000,
                items: [
                  {
                    variantId: var1Id,
                    sku: v1.sku,
                    title: 'E05 Integration Bag — Black',
                    qty: 1,
                    unitPricePaise: 150_000,
                    lineTotalPaise: 150_000,
                  },
                  {
                    variantId: var2Id,
                    sku: v2.sku,
                    title: 'E05 Integration Bag — Ivory',
                    qty: 2,
                    unitPricePaise: 200_000,
                    lineTotalPaise: 400_000,
                  },
                ],
              },
            ],
            subtotalPaise: BigInt(550_000),
            discountPaise: BigInt(0),
            shippingPaise: BigInt(10_000),
            taxPaise: BigInt(0),
            totalPaise: BigInt(560_000),
            expiresAt: new Date(Date.now() + 600_000),
          },
        });
        const lateOrder = await prismaOrdersRepository.createOrderFromQuote({
          userId,
          input: { quoteId: lateQuote.id, paymentMethod: 'online' },
          idempotencyKey: `e05-late-${Date.now()}`,
          requestHash: 'hash-late',
        });
        const lateAttempt = await prismaOrdersRepository.attachPaymentAttempt({
          orderId: lateOrder.id,
          providerOrderId: `order_rzp_late_${Date.now()}`,
          amountPaise: 560_000,
        });

        // Expire reservations and exhaust var2 ready stock
        await db.reservation.updateMany({
          where: { referenceId: lateOrder.id },
          data: { state: 'expired' },
        });
        await db.inventory.update({ where: { variantId: var1Id }, data: { reserved: 0 } });
        await db.inventory.update({
          where: { variantId: var2Id },
          data: { reserved: 0, onHand: 1 },
        });

        const lateResult = await prismaPaymentsRepository.recordCapturedPayment({
          providerOrderId: lateAttempt.paymentInitiation!.providerOrderId,
          providerPaymentId: `pay_rzp_late_${Date.now()}`,
          amountPaise: 560_000,
          currency: 'INR',
        });
        expect(lateResult.orderStatus).toBe('exception');
        const inv1After = await db.inventory.findUniqueOrThrow({ where: { variantId: var1Id } });
        expect(inv1After.allocated).toBe(inv1Before.allocated); // Zero partial leak on var1!
      } finally {
        await db.statusHistory.deleteMany({ where: { actorId: userId } });
        await db.payment.deleteMany({ where: { order: { userId } } });
        await db.paymentAttempt.deleteMany({ where: { order: { userId } } });
        await db.codRemittance.deleteMany({ where: { order: { userId } } });
        await db.shipmentItem.deleteMany({ where: { shipment: { order: { userId } } } });
        await db.shipment.deleteMany({ where: { order: { userId } } });
        await db.orderItem.deleteMany({ where: { order: { userId } } });
        await db.order.deleteMany({ where: { userId } });
        await db.checkoutQuote.deleteMany({ where: { userId } });
        await db.cartItem.deleteMany({ where: { cartId } });
        await db.cart.deleteMany({ where: { id: cartId } });
        await db.reservation.deleteMany({ where: { variantId: { in: [var1Id, var2Id] } } });
        await db.preorderBatch.deleteMany({ where: { id: batchId } });
        await db.inventory.deleteMany({ where: { variantId: { in: [var1Id, var2Id] } } });
        await db.variant.deleteMany({ where: { id: { in: [var1Id, var2Id] } } });
        await db.product.deleteMany({ where: { id: prodId } });
        await db.shippingRate.deleteMany({ where: { zoneId } });
        await db.shippingZone.deleteMany({ where: { id: zoneId } });
        await db.address.deleteMany({ where: { id: addrId } });
        await db.profile.deleteMany({ where: { id: userId } });
      }
    }, 30_000);
  },
);
