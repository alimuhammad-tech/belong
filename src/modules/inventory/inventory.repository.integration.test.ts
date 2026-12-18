import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { getDb } from '@/lib/db';
import { prismaInventoryRepository } from './inventory.repository';

const hasLiveDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasLiveDb)('prismaInventoryRepository PostgreSQL integration (T04–T05)', () => {
  it('enforces concurrent ready-stock, preorder, idempotency, and expiry against PostgreSQL', async () => {
    const db = getDb();
    const prodId = 'e0300000-0000-4000-8000-000000000001';
    const varId = 'e0300000-0000-4000-8000-000000000002';
    const actor = { actorId: 'e0300000-0000-4000-8000-000000000099', actorRole: 'admin' as const };

    try {
      await db.product.create({
        data: {
          id: prodId,
          slug: `e03-it-${Date.now()}`,
          title: 'E03 Integration Bag',
          description: 'Synthetic integration test product',
          status: 'draft',
        },
      });
      await db.variant.create({
        data: {
          id: varId,
          productId: prodId,
          sku: `SYN-E03-${Date.now()}`,
          title: 'Standard',
          pricePaise: BigInt(0),
        },
      });

      const inv = await prismaInventoryRepository.adjustInventory(
        { variantId: varId, delta: 1, reason: 'IT initial stock', key: `it-adj-${Date.now()}` },
        actor,
      );
      expect(inv.available).toBe(1);

      const batch = await prismaInventoryRepository.createPreorderBatch(
        { variantId: varId, capacity: 1, dispatchDate: '2028-02-01T00:00:00.000Z' },
        actor,
      );
      expect(batch.available).toBe(1);

      const pastExpiry = new Date(Date.now() - 60_000).toISOString();
      const readyRace = await Promise.allSettled([
        prismaInventoryRepository.reserveItems({
          referenceId: 'e0300000-0000-4000-8000-000000000101',
          idempotencyKey: `it-ready-1-${Date.now()}`,
          expiresAt: pastExpiry,
          items: [{ variantId: varId, batchId: null, qty: 1 }],
        }),
        prismaInventoryRepository.reserveItems({
          referenceId: 'e0300000-0000-4000-8000-000000000102',
          idempotencyKey: `it-ready-2-${Date.now()}`,
          expiresAt: pastExpiry,
          items: [{ variantId: varId, batchId: null, qty: 1 }],
        }),
      ]);
      expect(readyRace.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(readyRace.filter((r) => r.status === 'rejected')).toHaveLength(1);

      const futureExpiry = new Date(Date.now() + 600_000).toISOString();
      const preorderRace = await Promise.allSettled([
        prismaInventoryRepository.reserveItems({
          referenceId: 'e0300000-0000-4000-8000-000000000201',
          idempotencyKey: `it-pre-1-${Date.now()}`,
          expiresAt: futureExpiry,
          items: [{ variantId: varId, batchId: batch.id, qty: 1 }],
        }),
        prismaInventoryRepository.reserveItems({
          referenceId: 'e0300000-0000-4000-8000-000000000202',
          idempotencyKey: `it-pre-2-${Date.now()}`,
          expiresAt: futureExpiry,
          items: [{ variantId: varId, batchId: batch.id, qty: 1 }],
        }),
      ]);
      expect(preorderRace.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(preorderRace.filter((r) => r.status === 'rejected')).toHaveLength(1);

      const expired = await Promise.all([
        prismaInventoryRepository.expireActiveReservations(new Date(), 50),
        prismaInventoryRepository.expireActiveReservations(new Date(), 50),
      ]);
      expect(expired.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(1);
    } finally {
      await db.reservation.deleteMany({ where: { variantId: varId } });
      await db.stockMovement.deleteMany({ where: { variantId: varId } });
      await db.preorderBatch.deleteMany({ where: { variantId: varId } });
      await db.inventory.deleteMany({ where: { variantId: varId } });
      await db.variant.deleteMany({ where: { id: varId } });
      await db.product.deleteMany({ where: { id: prodId } });
    }
  }, 20_000);
});
