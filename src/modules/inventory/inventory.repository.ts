import 'server-only';
import { Prisma } from '@/generated/prisma/client';
import { AppError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import type { UserRole } from '@/modules/identity/identity.types';
import type {
  AdjustInventoryInput,
  CreatePreorderBatchInput,
  InventoryDto,
  PreorderBatchDto,
  ReservationDto,
  ReserveItemsRequest,
} from './inventory.types';

function toInventoryDto(row: {
  variantId: string;
  onHand: number;
  reserved: number;
  allocated: number;
  updatedAt: Date;
}): InventoryDto {
  return {
    variantId: row.variantId,
    onHand: row.onHand,
    reserved: row.reserved,
    allocated: row.allocated,
    available: Math.max(0, row.onHand - row.reserved - row.allocated),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toBatchDto(row: {
  id: string;
  variantId: string;
  capacity: number;
  reserved: number;
  allocated: number;
  dispatchDate: Date;
  isActive: boolean;
}): PreorderBatchDto {
  return {
    id: row.id,
    variantId: row.variantId,
    capacity: row.capacity,
    reserved: row.reserved,
    allocated: row.allocated,
    available: Math.max(0, row.capacity - row.reserved - row.allocated),
    dispatchDate: row.dispatchDate.toISOString(),
    isActive: row.isActive,
  };
}

function toReservationDto(row: {
  id: string;
  referenceId: string;
  variantId: string;
  batchId: string | null;
  qty: number;
  expiresAt: Date;
  state: 'active' | 'allocated' | 'released' | 'expired';
  idempotencyKey: string;
}): ReservationDto {
  return {
    id: row.id,
    referenceId: row.referenceId,
    variantId: row.variantId,
    batchId: row.batchId,
    qty: row.qty,
    expiresAt: row.expiresAt.toISOString(),
    state: row.state,
    idempotencyKey: row.idempotencyKey,
  };
}

function isRetryablePgError(error: unknown): boolean {
  const err = error as {
    code?: string;
    message?: string;
    meta?: { code?: string };
    cause?: { code?: string };
  };
  const code = err?.meta?.code ?? err?.cause?.code ?? err?.code;
  if (code === '40001' || code === '40P01' || code === 'P2034') {
    return true;
  }
  return Boolean(err?.message && (err.message.includes('40001') || err.message.includes('40P01')));
}

async function runSerializableTx<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  maxAttempts: number = 4,
): Promise<T> {
  const db = getDb();
  let attempt = 0;
  while (true) {
    try {
      return await db.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      attempt += 1;
      if (attempt >= maxAttempts || !isRetryablePgError(error)) {
        throw error;
      }
      await new Promise((r) => setTimeout(r, 15 * attempt));
    }
  }
}

export interface InventoryAuditActor {
  actorId: string;
  actorRole: UserRole;
}

export interface InventoryRepository {
  adjustInventory(input: AdjustInventoryInput, actor: InventoryAuditActor): Promise<InventoryDto>;
  createPreorderBatch(
    input: CreatePreorderBatchInput,
    actor: InventoryAuditActor,
  ): Promise<PreorderBatchDto>;
  reserveItems(input: ReserveItemsRequest): Promise<ReservationDto[]>;
  allocateReservationsForReference(referenceId: string): Promise<number>;
  releaseReservation(reservationId: string): Promise<boolean>;
  expireActiveReservations(now?: Date, limit?: number): Promise<number>;
}

export const prismaInventoryRepository: InventoryRepository = {
  async adjustInventory(input, actor) {
    return runSerializableTx(async (tx) => {
      const existingMovement = await tx.stockMovement.findUnique({
        where: { idempotencyKey: input.key },
      });
      if (existingMovement) {
        if (
          existingMovement.variantId !== input.variantId ||
          existingMovement.delta !== input.delta
        ) {
          throw new AppError(409, 'CONFLICT', 'Idempotency key reused with different payload.');
        }
        const current = await tx.inventory.findUnique({ where: { variantId: input.variantId } });
        if (!current) {
          throw new AppError(404, 'NOT_FOUND', 'Inventory record not found.');
        }
        return toInventoryDto(current);
      }

      const variant = await tx.variant.findUnique({
        where: { id: input.variantId },
        select: { id: true },
      });
      if (!variant) {
        throw new AppError(404, 'NOT_FOUND', 'Variant not found.');
      }

      await tx.$executeRaw`
        INSERT INTO "inventory" ("variant_id", "on_hand", "reserved", "allocated", "updated_at")
        VALUES (${input.variantId}::uuid, 0, 0, 0, now())
        ON CONFLICT ("variant_id") DO NOTHING
      `;

      const rows = await tx.$queryRaw<
        Array<{
          variant_id: string;
          on_hand: number;
          reserved: number;
          allocated: number;
          updated_at: Date;
        }>
      >`
        SELECT "variant_id", "on_hand", "reserved", "allocated", "updated_at"
        FROM "inventory"
        WHERE "variant_id" = ${input.variantId}::uuid
        FOR UPDATE
      `;
      const locked = rows[0];
      if (!locked) {
        throw new AppError(404, 'NOT_FOUND', 'Inventory record not found.');
      }

      const nextOnHand = locked.on_hand + input.delta;
      if (nextOnHand < 0 || nextOnHand < locked.reserved + locked.allocated) {
        throw new AppError(
          409,
          'CONFLICT',
          'Adjustment would reduce on-hand stock below reserved and allocated quantities.',
        );
      }

      const updated = await tx.inventory.update({
        where: { variantId: input.variantId },
        data: { onHand: nextOnHand },
      });

      await tx.stockMovement.create({
        data: {
          variantId: input.variantId,
          delta: input.delta,
          reason: input.reason,
          actorId: actor.actorId,
          reference: input.reference ?? null,
          idempotencyKey: input.key,
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'inventory',
          entityId: input.variantId,
          action: 'inventory.adjusted',
          actorId: actor.actorId,
          actorRole: actor.actorRole,
          metadata: { delta: input.delta, reason: input.reason, nextOnHand },
        },
      });

      return toInventoryDto(updated);
    });
  },

  async createPreorderBatch(input, actor) {
    const db = getDb();
    return db.$transaction(async (tx) => {
      const variant = await tx.variant.findUnique({
        where: { id: input.variantId },
        select: { id: true },
      });
      if (!variant) {
        throw new AppError(404, 'NOT_FOUND', 'Variant not found.');
      }

      const created = await tx.preorderBatch.create({
        data: {
          variantId: input.variantId,
          capacity: input.capacity,
          dispatchDate: new Date(input.dispatchDate),
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'preorder_batch',
          entityId: created.id,
          action: 'preorder_batch.created',
          actorId: actor.actorId,
          actorRole: actor.actorRole,
          metadata: { variantId: input.variantId, capacity: input.capacity },
        },
      });

      return toBatchDto(created);
    });
  },

  async reserveItems(input) {
    const sortedItems = [...input.items].sort((a, b) => {
      const vCmp = a.variantId.localeCompare(b.variantId);
      if (vCmp !== 0) return vCmp;
      return (a.batchId ?? '').localeCompare(b.batchId ?? '');
    });
    const expectedKeys = sortedItems.map((_, i) => `${input.idempotencyKey}:${i}`);

    return runSerializableTx(async (tx) => {
      const existing = await tx.reservation.findMany({
        where: { idempotencyKey: { in: expectedKeys } },
        orderBy: { idempotencyKey: 'asc' },
      });
      if (existing.length > 0) {
        const matchesAll =
          existing.length === sortedItems.length &&
          sortedItems.every((item, i) => {
            const row = existing[i];
            return (
              row !== undefined &&
              row.referenceId === input.referenceId &&
              row.variantId === item.variantId &&
              row.batchId === (item.batchId ?? null) &&
              row.qty === item.qty
            );
          });

        if (!matchesAll) {
          throw new AppError(409, 'CONFLICT', 'Idempotency key reused with different payload.');
        }
        return existing.map(toReservationDto);
      }

      const created: ReservationDto[] = [];
      const expiresAt = new Date(input.expiresAt);

      for (let i = 0; i < sortedItems.length; i += 1) {
        const item = sortedItems[i]!;
        const itemKey = expectedKeys[i]!;

        if (item.batchId) {
          const batchRows = await tx.$queryRaw<
            Array<{
              id: string;
              capacity: number;
              reserved: number;
              allocated: number;
              is_active: boolean;
            }>
          >`
            SELECT "id", "capacity", "reserved", "allocated", "is_active"
            FROM "preorder_batches"
            WHERE "id" = ${item.batchId}::uuid AND "variant_id" = ${item.variantId}::uuid
            FOR UPDATE
          `;
          const batch = batchRows[0];
          if (!batch || !batch.is_active) {
            throw new AppError(409, 'CONFLICT', 'Pre-order batch is unavailable.');
          }
          const available = batch.capacity - batch.reserved - batch.allocated;
          if (available < item.qty) {
            throw new AppError(409, 'CONFLICT', 'Insufficient pre-order batch capacity.');
          }

          await tx.preorderBatch.update({
            where: { id: batch.id },
            data: { reserved: batch.reserved + item.qty },
          });
        } else {
          const invRows = await tx.$queryRaw<
            Array<{ variant_id: string; on_hand: number; reserved: number; allocated: number }>
          >`
            SELECT "variant_id", "on_hand", "reserved", "allocated"
            FROM "inventory"
            WHERE "variant_id" = ${item.variantId}::uuid
            FOR UPDATE
          `;
          const inv = invRows[0];
          if (!inv) {
            throw new AppError(409, 'CONFLICT', 'Variant is out of stock.');
          }
          const available = inv.on_hand - inv.reserved - inv.allocated;
          if (available < item.qty) {
            throw new AppError(409, 'CONFLICT', 'Insufficient stock available.');
          }

          await tx.inventory.update({
            where: { variantId: item.variantId },
            data: { reserved: inv.reserved + item.qty },
          });
        }

        const row = await tx.reservation.create({
          data: {
            referenceId: input.referenceId,
            variantId: item.variantId,
            batchId: item.batchId ?? null,
            qty: item.qty,
            expiresAt,
            state: 'active',
            idempotencyKey: itemKey,
          },
        });
        created.push(toReservationDto(row));
      }

      return created;
    });
  },

  async allocateReservationsForReference(referenceId) {
    return runSerializableTx(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ id: string; variant_id: string; batch_id: string | null; qty: number }>
      >`
        SELECT "id", "variant_id", "batch_id", "qty"
        FROM "reservations"
        WHERE "reference_id" = ${referenceId}::uuid AND "state" = 'active'
        ORDER BY "variant_id" ASC, "batch_id" ASC NULLS FIRST
        FOR UPDATE
      `;

      for (const r of rows) {
        if (r.batch_id) {
          await tx.$executeRaw`
            UPDATE "preorder_batches"
            SET "reserved" = "reserved" - ${r.qty}, "allocated" = "allocated" + ${r.qty}, "updated_at" = now()
            WHERE "id" = ${r.batch_id}::uuid
          `;
        } else {
          await tx.$executeRaw`
            UPDATE "inventory"
            SET "reserved" = "reserved" - ${r.qty}, "allocated" = "allocated" + ${r.qty}, "updated_at" = now()
            WHERE "variant_id" = ${r.variant_id}::uuid
          `;
        }
        await tx.reservation.update({
          where: { id: r.id },
          data: { state: 'allocated' },
        });
      }

      return rows.length;
    });
  },

  async releaseReservation(reservationId) {
    return runSerializableTx(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          variant_id: string;
          batch_id: string | null;
          qty: number;
          state: string;
        }>
      >`
        SELECT "id", "variant_id", "batch_id", "qty", "state"
        FROM "reservations"
        WHERE "id" = ${reservationId}::uuid
        FOR UPDATE
      `;
      const row = rows[0];
      if (!row || row.state !== 'active') {
        return false;
      }

      if (row.batch_id) {
        await tx.$executeRaw`
          UPDATE "preorder_batches"
          SET "reserved" = "reserved" - ${row.qty}, "updated_at" = now()
          WHERE "id" = ${row.batch_id}::uuid
        `;
      } else {
        await tx.$executeRaw`
          UPDATE "inventory"
          SET "reserved" = "reserved" - ${row.qty}, "updated_at" = now()
          WHERE "variant_id" = ${row.variant_id}::uuid
        `;
      }

      await tx.reservation.update({
        where: { id: row.id },
        data: { state: 'released' },
      });
      return true;
    });
  },

  async expireActiveReservations(now = new Date(), limit = 100) {
    const boundedLimit = Math.min(Math.max(1, Math.trunc(limit)), 500);

    return runSerializableTx(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ id: string; variant_id: string; batch_id: string | null; qty: number }>
      >(Prisma.sql`
        SELECT "id", "variant_id", "batch_id", "qty"
        FROM "reservations"
        WHERE "state" = 'active' AND "expires_at" <= ${now}
        ORDER BY "expires_at" ASC
        LIMIT ${boundedLimit}
        FOR UPDATE SKIP LOCKED
      `);

      // Sort deterministically by (variant_id, batch_id) before locking inventory/batch rows.
      const ordered = [...rows].sort((a, b) => {
        const vCmp = a.variant_id.localeCompare(b.variant_id);
        if (vCmp !== 0) return vCmp;
        return (a.batch_id ?? '').localeCompare(b.batch_id ?? '');
      });

      for (const r of ordered) {
        if (r.batch_id) {
          await tx.$executeRaw`
            UPDATE "preorder_batches"
            SET "reserved" = "reserved" - ${r.qty}, "updated_at" = now()
            WHERE "id" = ${r.batch_id}::uuid
          `;
        } else {
          await tx.$executeRaw`
            UPDATE "inventory"
            SET "reserved" = "reserved" - ${r.qty}, "updated_at" = now()
            WHERE "variant_id" = ${r.variant_id}::uuid
          `;
        }
        await tx.reservation.update({
          where: { id: r.id },
          data: { state: 'expired' },
        });
      }

      return ordered.length;
    });
  },
};
