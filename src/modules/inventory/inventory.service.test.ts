import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  getDb: vi.fn(),
}));

import { AppError } from '@/lib/api-error';
import type { IdentityDependencies } from '@/modules/identity/identity.service';
import type { InventoryRepository } from './inventory.repository';
import {
  adjustInventoryForAdmin,
  allocateStockForOrder,
  createPreorderBatchForAdmin,
  expireStaleReservations,
  releaseStockReservation,
  reserveStockForCheckout,
  type InventoryDependencies,
} from './inventory.service';
import type { InventoryDto, PreorderBatchDto, ReservationDto } from './inventory.types';

function createMemoryInventoryDeps(isAdminMfa: boolean = true): InventoryDependencies {
  const inventories = new Map<string, InventoryDto>();
  const batches = new Map<string, PreorderBatchDto>();
  const reservations = new Map<string, ReservationDto>();
  const movementKeys = new Map<string, { variantId: string; delta: number }>();

  const identityDeps: IdentityDependencies = {
    getSessionUser: async () =>
      isAdminMfa
        ? { userId: 'admin-1', emailVerified: true, aal: 'aal2' }
        : { userId: 'cust-1', emailVerified: true, aal: 'aal1' },
    repository: {
      async findOrCreateCustomerProfile(userId) {
        return { id: userId, role: isAdminMfa ? 'admin' : 'customer' };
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
      async createAuditLog() {
        // No-op in memory stub
      },
      async listRecentAuditLogs() {
        return { items: [], nextCursor: null };
      },
    },
  };

  const repository: InventoryRepository = {
    async adjustInventory(input) {
      const existing = movementKeys.get(input.key);
      if (existing) {
        if (existing.variantId !== input.variantId || existing.delta !== input.delta) {
          throw new AppError(409, 'CONFLICT', 'Idempotency key reused with different payload.');
        }
        return inventories.get(input.variantId)!;
      }

      const curr = inventories.get(input.variantId) ?? {
        variantId: input.variantId,
        onHand: 0,
        reserved: 0,
        allocated: 0,
        available: 0,
        updatedAt: new Date().toISOString(),
      };
      const nextOnHand = curr.onHand + input.delta;
      if (nextOnHand < curr.reserved + curr.allocated) {
        throw new AppError(409, 'CONFLICT', 'Cannot reduce below reserved+allocated.');
      }

      const updated: InventoryDto = {
        ...curr,
        onHand: nextOnHand,
        available: nextOnHand - curr.reserved - curr.allocated,
        updatedAt: new Date().toISOString(),
      };
      inventories.set(input.variantId, updated);
      movementKeys.set(input.key, { variantId: input.variantId, delta: input.delta });
      return updated;
    },

    async createPreorderBatch(input) {
      const batch: PreorderBatchDto = {
        id: `batch-${batches.size + 1}`,
        variantId: input.variantId,
        capacity: input.capacity,
        reserved: 0,
        allocated: 0,
        available: input.capacity,
        dispatchDate: input.dispatchDate,
        isActive: true,
      };
      batches.set(batch.id, batch);
      return batch;
    },

    async reserveItems(input) {
      const created: ReservationDto[] = [];
      for (let i = 0; i < input.items.length; i += 1) {
        const item = input.items[i]!;
        if (item.batchId) {
          const batch = batches.get(item.batchId);
          if (!batch || batch.available < item.qty) {
            throw new AppError(409, 'CONFLICT', 'Insufficient pre-order batch capacity.');
          }
          batch.reserved += item.qty;
          batch.available -= item.qty;
        } else {
          const inv = inventories.get(item.variantId);
          if (!inv || inv.available < item.qty) {
            throw new AppError(409, 'CONFLICT', 'Insufficient stock available.');
          }
          inv.reserved += item.qty;
          inv.available -= item.qty;
        }

        const res: ReservationDto = {
          id: `res-${reservations.size + 1}`,
          referenceId: input.referenceId,
          variantId: item.variantId,
          batchId: item.batchId ?? null,
          qty: item.qty,
          expiresAt: input.expiresAt,
          state: 'active',
          idempotencyKey: `${input.idempotencyKey}:${i}`,
        };
        reservations.set(res.id, res);
        created.push(res);
      }
      return created;
    },

    async allocateReservationsForReference(referenceId) {
      let count = 0;
      for (const r of reservations.values()) {
        if (r.referenceId === referenceId && r.state === 'active') {
          r.state = 'allocated';
          if (r.batchId) {
            const b = batches.get(r.batchId)!;
            b.reserved -= r.qty;
            b.allocated += r.qty;
          } else {
            const inv = inventories.get(r.variantId)!;
            inv.reserved -= r.qty;
            inv.allocated += r.qty;
          }
          count += 1;
        }
      }
      return count;
    },

    async releaseReservation(reservationId) {
      const r = reservations.get(reservationId);
      if (!r || r.state !== 'active') {
        return false;
      }
      r.state = 'released';
      if (r.batchId) {
        const b = batches.get(r.batchId)!;
        b.reserved -= r.qty;
        b.available += r.qty;
      } else {
        const inv = inventories.get(r.variantId)!;
        inv.reserved -= r.qty;
        inv.available += r.qty;
      }
      return true;
    },

    async expireActiveReservations(now = new Date()) {
      let count = 0;
      for (const r of reservations.values()) {
        if (r.state === 'active' && new Date(r.expiresAt) <= now) {
          r.state = 'expired';
          if (r.batchId) {
            const b = batches.get(r.batchId)!;
            b.reserved -= r.qty;
            b.available += r.qty;
          } else {
            const inv = inventories.get(r.variantId)!;
            inv.reserved -= r.qty;
            inv.available += r.qty;
          }
          count += 1;
        }
      }
      return count;
    },
  };

  return { repository, identityDeps };
}

describe('Inventory T04–T05: ready stock, preorder capacity, and idempotent expiry', () => {
  const variantId = '11111111-1111-4111-8111-111111111111';

  it('T04: concurrent race allows only one buyer for last ready-stock unit and releases once on expiry', async () => {
    const deps = createMemoryInventoryDeps(true);
    await adjustInventoryForAdmin(
      { variantId, delta: 1, reason: 'Initial stock', key: 'init-1' },
      deps,
    );

    const pastExpiry = new Date(Date.now() - 60_000).toISOString();
    const results = await Promise.allSettled([
      reserveStockForCheckout(
        {
          referenceId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          idempotencyKey: 'order-1',
          expiresAt: pastExpiry,
          items: [{ variantId, batchId: null, qty: 1 }],
        },
        deps,
      ),
      reserveStockForCheckout(
        {
          referenceId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          idempotencyKey: 'order-2',
          expiresAt: pastExpiry,
          items: [{ variantId, batchId: null, qty: 1 }],
        },
        deps,
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const expiredCounts = await Promise.all([
      expireStaleReservations(new Date(), 100, deps),
      expireStaleReservations(new Date(), 100, deps),
    ]);
    expect(expiredCounts.reduce((a, b) => a + b, 0)).toBe(1);
    expect(await releaseStockReservation(fulfilled[0]!.value[0]!.id, deps)).toBe(false);
  });

  it('T05: concurrent race enforces preorder batch capacity and allocates on confirmation', async () => {
    const deps = createMemoryInventoryDeps(true);
    const batch = await createPreorderBatchForAdmin(
      { variantId, capacity: 2, dispatchDate: '2028-01-15T00:00:00.000Z' },
      deps,
    );

    const futureExpiry = new Date(Date.now() + 600_000).toISOString();
    const results = await Promise.allSettled([
      reserveStockForCheckout(
        {
          referenceId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          idempotencyKey: 'pre-1',
          expiresAt: futureExpiry,
          items: [{ variantId, batchId: batch.id, qty: 2 }],
        },
        deps,
      ),
      reserveStockForCheckout(
        {
          referenceId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
          idempotencyKey: 'pre-2',
          expiresAt: futureExpiry,
          items: [{ variantId, batchId: batch.id, qty: 1 }],
        },
        deps,
      ),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);

    const winnerRef = results.find((r) => r.status === 'fulfilled')!.value[0]!.referenceId;
    expect(await allocateStockForOrder(winnerRef, deps)).toBe(1);
  });
});
