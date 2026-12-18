import 'server-only';
import { Prisma } from '@/generated/prisma/client';
import { AppError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import { isRetryablePgError } from '@/lib/db-retry';
import type { UserRole } from '@/modules/identity/identity.types';
import type {
  AdminRefundDto,
  AdminRefundInput,
  CancelOrderInput,
  CancelOrderResultDto,
  CodRemittanceDto,
  ShipmentStatusValue,
  TransitionShipmentInput,
  UpdateCodRemittanceInput,
} from './fulfilment.types';
import type { ShipmentDto } from './orders.types';

const COUPON_NO_RECLAIM_DISCLOSURE =
  'Coupon discounts applied to this order cannot be re-claimed or re-used after cancellation.';

const ALLOWED_SHIPMENT_TRANSITIONS: Record<ShipmentStatusValue, ShipmentStatusValue[]> = {
  awaiting_stock: ['ready'],
  ready: ['packed', 'dispatched'],
  packed: ['dispatched'],
  dispatched: ['delivered'],
  delivered: [],
  cancelled: [],
};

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

export interface RefundSubmissionTarget {
  refundId: string;
  providerPaymentId: string;
  amountPaise: number;
}

export interface FulfilmentRepository {
  cancelOrderItems(params: {
    userId: string;
    orderId: string;
    input: CancelOrderInput;
    idempotencyKey: string;
    requestHash: string;
  }): Promise<{
    result: CancelOrderResultDto;
    refundSubmission: RefundSubmissionTarget | null;
  }>;
  transitionShipment(params: {
    shipmentId: string;
    input: TransitionShipmentInput;
    actorId: string;
    actorRole: UserRole;
  }): Promise<ShipmentDto>;
  createRefundRequest(params: {
    input: AdminRefundInput;
    idempotencyKey: string;
    actorId: string;
    actorRole: UserRole;
  }): Promise<{
    refund: AdminRefundDto;
    providerPaymentId: string;
    shouldSubmit: boolean;
  }>;
  completeRefundSubmission(params: {
    refundId: string;
    providerRefundId: string | null;
    succeeded: boolean;
    actorId: string;
    actorRole: UserRole;
  }): Promise<AdminRefundDto>;
  updateCodRemittance(params: {
    remittanceId: string;
    input: UpdateCodRemittanceInput;
    actorId: string;
    actorRole: UserRole;
  }): Promise<CodRemittanceDto>;
}

export const prismaFulfilmentRepository: FulfilmentRepository = {
  async cancelOrderItems({ userId, orderId, input, idempotencyKey, requestHash }) {
    const cancelKey = `cancel:${orderId}:${idempotencyKey}`;

    return runSerializableTx(async (tx) => {
      const orderRows = await tx.$queryRaw<
        Array<{
          id: string;
          user_id: string;
          status: string;
          payment_method: 'online' | 'cod';
          discount_paise: bigint;
        }>
      >`
        SELECT id, user_id, status, payment_method, discount_paise
        FROM "orders"
        WHERE id = ${orderId}::uuid AND user_id = ${userId}::uuid
        FOR UPDATE
      `;
      const order = orderRows[0];
      if (!order) {
        throw new AppError(404, 'NOT_FOUND', 'Order not found.');
      }

      const priorIdem = await tx.statusHistory.findFirst({
        where: {
          entityType: 'order_cancel_idem',
          entityId: order.id,
          toStatus: idempotencyKey,
        },
      });
      if (priorIdem) {
        if (priorIdem.fromStatus !== requestHash) {
          throw new AppError(409, 'CONFLICT', 'Idempotency-Key reused with different payload.');
        }
        const existingRefund = await tx.refund.findUnique({ where: { idempotencyKey: cancelKey } });
        return {
          result: {
            orderId: order.id,
            orderStatus: order.status,
            refundedAmountPaise: existingRefund ? Number(existingRefund.amountPaise) : 0,
            refundId: existingRefund?.id ?? null,
            couponDisclosure:
              Number(order.discount_paise) > 0 ? COUPON_NO_RECLAIM_DISCLOSURE : null,
          },
          refundSubmission: null,
        };
      }

      const orderItems = await tx.orderItem.findMany({
        where: { orderId: order.id },
        include: {
          shipmentItems: { include: { shipment: true } },
        },
      });
      const itemMap = new Map(orderItems.map((i) => [i.id, i]));

      const shipments = await tx.$queryRaw<
        Array<{
          id: string;
          mode: 'ready' | 'preorder';
          batch_id: string | null;
          fee_paise: bigint;
          status: string;
        }>
      >`
        SELECT id, mode, batch_id, fee_paise, status
        FROM "shipments"
        WHERE order_id = ${order.id}::uuid
        ORDER BY id ASC
        FOR UPDATE
      `;
      const shipmentMap = new Map(shipments.map((s) => [s.id, s]));

      let itemRefundPaise = 0;
      const stockReleases: Array<{
        variantId: string;
        mode: 'ready' | 'preorder';
        batchId: string | null;
        qty: number;
      }> = [];

      for (const reqItem of input.items) {
        const oi = itemMap.get(reqItem.orderItemId);
        if (!oi) {
          throw new AppError(404, 'NOT_FOUND', 'Order item not found.');
        }
        const remainingQty = oi.qty - oi.cancelledQty;
        if (reqItem.qty > remainingQty) {
          throw new AppError(
            422,
            'UNPROCESSABLE_ENTITY',
            'Cancellation quantity exceeds remaining quantity.',
          );
        }

        const si = oi.shipmentItems[0];
        const shipment = si ? shipmentMap.get(si.shipmentId) : undefined;
        if (
          shipment &&
          (shipment.status === 'dispatched' ||
            shipment.status === 'delivered' ||
            shipment.status === 'cancelled')
        ) {
          throw new AppError(
            409,
            'CONFLICT',
            'Cannot cancel items from a dispatched or closed shipment.',
          );
        }

        // Exact cumulative integer paise calculation avoids floor-division over-refunds.
        const itemNetTotal =
          Number(oi.unitPricePaise) * oi.qty - Number(oi.discountPaise) + Number(oi.taxPaise);
        const cumulativeAfter = Math.floor(
          (itemNetTotal * (oi.cancelledQty + reqItem.qty)) / oi.qty,
        );
        const cumulativeBefore = Math.floor((itemNetTotal * oi.cancelledQty) / oi.qty);
        itemRefundPaise += Math.max(0, cumulativeAfter - cumulativeBefore);

        stockReleases.push({
          variantId: oi.variantId,
          mode: shipment?.mode ?? 'ready',
          batchId: shipment?.batch_id ?? null,
          qty: reqItem.qty,
        });
      }

      const isPendingPayment = order.status === 'pending_payment';
      const isAllocatedOrder =
        order.status === 'confirmed' || order.status === 'partially_fulfilled';

      if (isPendingPayment || isAllocatedOrder) {
        const sortedReleases = [...stockReleases].sort((a, b) => {
          const vCmp = a.variantId.localeCompare(b.variantId);
          if (vCmp !== 0) return vCmp;
          return (a.batchId ?? '').localeCompare(b.batchId ?? '');
        });

        for (let idx = 0; idx < sortedReleases.length; idx += 1) {
          const rel = sortedReleases[idx]!;
          if (rel.mode === 'preorder' && rel.batchId) {
            await tx.$queryRaw`SELECT id FROM "preorder_batches" WHERE id = ${rel.batchId}::uuid FOR UPDATE`;
            if (isPendingPayment) {
              await tx.$executeRaw`
                UPDATE "preorder_batches"
                SET "reserved" = GREATEST(0, "reserved" - ${rel.qty}), "updated_at" = now()
                WHERE id = ${rel.batchId}::uuid
              `;
            } else {
              await tx.$executeRaw`
                UPDATE "preorder_batches"
                SET "allocated" = GREATEST(0, "allocated" - ${rel.qty}), "updated_at" = now()
                WHERE id = ${rel.batchId}::uuid
              `;
            }
          } else {
            await tx.$queryRaw`SELECT variant_id FROM "inventory" WHERE variant_id = ${rel.variantId}::uuid FOR UPDATE`;
            if (isPendingPayment) {
              await tx.$executeRaw`
                UPDATE "inventory"
                SET "reserved" = GREATEST(0, "reserved" - ${rel.qty}), "updated_at" = now()
                WHERE variant_id = ${rel.variantId}::uuid
              `;
            } else {
              await tx.$executeRaw`
                UPDATE "inventory"
                SET "allocated" = GREATEST(0, "allocated" - ${rel.qty}), "updated_at" = now()
                WHERE variant_id = ${rel.variantId}::uuid
              `;
            }
          }

          await tx.stockMovement.create({
            data: {
              variantId: rel.variantId,
              delta: rel.qty,
              reason: 'order_cancelled',
              actorId: userId,
              reference: order.id,
              idempotencyKey: `${cancelKey}:stock:${idx}`,
            },
          });
        }

        if (isPendingPayment) {
          await tx.reservation.updateMany({
            where: { referenceId: order.id, state: 'active' },
            data: { state: 'released' },
          });
        }
      }

      const cancelQtyByItem = new Map(input.items.map((i) => [i.orderItemId, i.qty]));
      for (const reqItem of input.items) {
        await tx.orderItem.update({
          where: { id: reqItem.orderItemId },
          data: { cancelledQty: { increment: reqItem.qty } },
        });
      }

      let shippingRefundPaise = 0;
      for (const s of shipments) {
        if (s.status === 'cancelled') continue;
        const sItems = orderItems.filter((oi) =>
          oi.shipmentItems.some((si) => si.shipmentId === s.id),
        );
        const allCancelled = sItems.every((oi) => {
          const addedCancel = cancelQtyByItem.get(oi.id) ?? 0;
          return oi.cancelledQty + addedCancel >= oi.qty;
        });
        if (allCancelled && sItems.length > 0) {
          await tx.shipment.update({ where: { id: s.id }, data: { status: 'cancelled' } });
          shippingRefundPaise += Number(s.fee_paise);
        }
      }

      const allOrderItemsCancelled = orderItems.every((oi) => {
        const addedCancel = cancelQtyByItem.get(oi.id) ?? 0;
        return oi.cancelledQty + addedCancel >= oi.qty;
      });
      const nextOrderStatus = allOrderItemsCancelled ? 'cancelled' : order.status;
      if (nextOrderStatus !== order.status) {
        await tx.order.update({ where: { id: order.id }, data: { status: 'cancelled' } });
        await tx.statusHistory.create({
          data: {
            entityType: 'order',
            entityId: order.id,
            fromStatus: order.status,
            toStatus: 'cancelled',
            actorId: userId,
            reason: input.reason,
          },
        });
      }

      if (order.payment_method === 'cod') {
        const remittance = await tx.codRemittance.findFirst({ where: { orderId: order.id } });
        if (remittance) {
          const nextExpected = allOrderItemsCancelled
            ? 0
            : Math.max(
                0,
                Number(remittance.expectedAmountPaise) - itemRefundPaise - shippingRefundPaise,
              );
          await tx.codRemittance.update({
            where: { id: remittance.id },
            data: {
              expectedAmountPaise: BigInt(nextExpected),
              ...(nextExpected === 0
                ? {
                    status: 'remitted',
                    collectedAmountPaise: BigInt(0),
                    remittedAmountPaise: BigInt(0),
                  }
                : {}),
            },
          });
        }
      }

      await tx.statusHistory.create({
        data: {
          entityType: 'order_cancel_idem',
          entityId: order.id,
          fromStatus: requestHash,
          toStatus: idempotencyKey,
          actorId: userId,
          reason: input.reason,
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'order',
          entityId: order.id,
          action: 'order.cancelled_items',
          actorId: userId,
          actorRole: 'customer',
          metadata: { nextOrderStatus, itemRefundPaise, shippingRefundPaise },
        },
      });

      const capturedPayment = await tx.payment.findFirst({
        where: { orderId: order.id },
        orderBy: { capturedAt: 'desc' },
      });

      let refundedAmountPaise = 0;
      let refundId: string | null = null;
      let refundSubmission: RefundSubmissionTarget | null = null;

      if (capturedPayment) {
        const priorRefunds = await tx.refund.aggregate({
          where: {
            paymentId: capturedPayment.id,
            status: { in: ['requested', 'submitted', 'succeeded'] },
          },
          _sum: { amountPaise: true },
        });
        const alreadyRefunded = Number(priorRefunds._sum.amountPaise ?? 0);
        const maxEligible = Math.max(
          0,
          Number(capturedPayment.capturedAmountPaise) - alreadyRefunded,
        );
        refundedAmountPaise = Math.min(maxEligible, itemRefundPaise + shippingRefundPaise);

        if (refundedAmountPaise > 0) {
          const createdRefund = await tx.refund.create({
            data: {
              orderId: order.id,
              paymentId: capturedPayment.id,
              amountPaise: BigInt(refundedAmountPaise),
              idempotencyKey: cancelKey,
              reason: input.reason,
              status: 'submitted',
            },
          });
          refundId = createdRefund.id;
          refundSubmission = {
            refundId: createdRefund.id,
            providerPaymentId: capturedPayment.providerPaymentId,
            amountPaise: refundedAmountPaise,
          };
        }
      }

      return {
        result: {
          orderId: order.id,
          orderStatus: nextOrderStatus,
          refundedAmountPaise,
          refundId,
          couponDisclosure: Number(order.discount_paise) > 0 ? COUPON_NO_RECLAIM_DISCLOSURE : null,
        },
        refundSubmission,
      };
    });
  },

  async transitionShipment({ shipmentId, input, actorId, actorRole }) {
    return runSerializableTx(async (tx) => {
      const sRows = await tx.$queryRaw<
        Array<{
          id: string;
          order_id: string;
          mode: 'ready' | 'preorder';
          batch_id: string | null;
          fee_paise: bigint;
          status: ShipmentStatusValue;
        }>
      >`
        SELECT id, order_id, mode, batch_id, fee_paise, status
        FROM "shipments"
        WHERE id = ${shipmentId}::uuid
        FOR UPDATE
      `;
      const shipment = sRows[0];
      if (!shipment) {
        throw new AppError(404, 'NOT_FOUND', 'Shipment not found.');
      }

      const orderRows = await tx.$queryRaw<Array<{ id: string; status: string }>>`
        SELECT id, status FROM "orders" WHERE id = ${shipment.order_id}::uuid FOR UPDATE
      `;
      const order = orderRows[0];
      if (!order || (order.status !== 'confirmed' && order.status !== 'partially_fulfilled')) {
        throw new AppError(409, 'CONFLICT', 'Order is not in a fulfillable state.');
      }

      const allowed = ALLOWED_SHIPMENT_TRANSITIONS[shipment.status];
      if (!allowed.includes(input.targetStatus)) {
        throw new AppError(
          409,
          'CONFLICT',
          `Cannot transition shipment from ${shipment.status} to ${input.targetStatus}.`,
        );
      }

      if (input.targetStatus === 'dispatched') {
        const shipmentItems = await tx.shipmentItem.findMany({
          where: { shipmentId: shipment.id },
          include: { orderItem: true },
        });
        const activeItems = shipmentItems.filter(
          (si) => si.orderItem.qty - si.orderItem.cancelledQty > 0,
        );
        if (activeItems.length === 0) {
          throw new AppError(409, 'CONFLICT', 'Cannot dispatch a shipment with zero active items.');
        }

        if (shipment.mode === 'ready') {
          const sorted = [...activeItems].sort((a, b) =>
            a.orderItem.variantId.localeCompare(b.orderItem.variantId),
          );
          for (const si of sorted) {
            const activeQty = si.orderItem.qty - si.orderItem.cancelledQty;
            await tx.$queryRaw`SELECT variant_id FROM "inventory" WHERE variant_id = ${si.orderItem.variantId}::uuid FOR UPDATE`;
            await tx.$executeRaw`
              UPDATE "inventory"
              SET "on_hand" = "on_hand" - ${activeQty}, "allocated" = "allocated" - ${activeQty}, "updated_at" = now()
              WHERE variant_id = ${si.orderItem.variantId}::uuid
            `;
            await tx.stockMovement.create({
              data: {
                variantId: si.orderItem.variantId,
                delta: -activeQty,
                reason: 'shipment_dispatched',
                actorId,
                reference: shipment.id,
                idempotencyKey: `dispatch:${shipment.id}:${si.orderItem.variantId}`,
              },
            });
          }
        }
      }

      const updated = await tx.shipment.update({
        where: { id: shipment.id },
        data: {
          status: input.targetStatus,
          ...(input.courier !== undefined ? { courier: input.courier } : {}),
          ...(input.trackingNumber !== undefined ? { trackingNumber: input.trackingNumber } : {}),
        },
      });

      // Derive aggregate Order.status from non-cancelled shipments (DATABASE_DESIGN.md).
      const allShipments = await tx.shipment.findMany({
        where: { orderId: order.id, status: { not: 'cancelled' } },
        select: { status: true },
      });
      if (allShipments.length > 0) {
        const allDelivered = allShipments.every((s) => s.status === 'delivered');
        const anyDispatchedOrDelivered = allShipments.some(
          (s) => s.status === 'dispatched' || s.status === 'delivered',
        );
        const derivedOrderStatus = allDelivered
          ? 'fulfilled'
          : anyDispatchedOrDelivered
            ? 'partially_fulfilled'
            : order.status;
        if (derivedOrderStatus !== order.status) {
          await tx.order.update({
            where: { id: order.id },
            data: { status: derivedOrderStatus },
          });
        }
      }

      await tx.statusHistory.create({
        data: {
          entityType: 'shipment',
          entityId: shipment.id,
          fromStatus: shipment.status,
          toStatus: input.targetStatus,
          actorId,
          reason: input.reason ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'shipment',
          entityId: shipment.id,
          action: 'shipment.transitioned',
          actorId,
          actorRole,
          metadata: { from: shipment.status, to: input.targetStatus },
        },
      });

      return {
        id: updated.id,
        mode: updated.mode,
        batchId: updated.batchId,
        feePaise: Number(updated.feePaise),
        status: updated.status,
        courier: updated.courier,
        trackingNumber: updated.trackingNumber,
      };
    });
  },

  async createRefundRequest({ input, idempotencyKey, actorId, actorRole }) {
    return runSerializableTx(async (tx) => {
      const existing = await tx.refund.findUnique({ where: { idempotencyKey } });
      if (existing) {
        if (
          existing.orderId !== input.orderId ||
          Number(existing.amountPaise) !== input.amountPaise
        ) {
          throw new AppError(
            409,
            'CONFLICT',
            'Idempotency-Key reused with different refund payload.',
          );
        }
        if (existing.status === 'submitted') {
          throw new AppError(409, 'CONFLICT', 'Refund submission already in progress.');
        }
        if (existing.status === 'succeeded') {
          const p = await tx.payment.findUniqueOrThrow({ where: { id: existing.paymentId } });
          return {
            refund: {
              id: existing.id,
              orderId: existing.orderId,
              paymentId: existing.paymentId,
              amountPaise: Number(existing.amountPaise),
              providerRefundId: existing.providerRefundId,
              status: existing.status,
              reason: existing.reason,
            },
            providerPaymentId: p.providerPaymentId,
            shouldSubmit: false,
          };
        }
        throw new AppError(
          409,
          'CONFLICT',
          'Prior refund attempt failed; use a new Idempotency-Key after verifying provider state.',
        );
      }

      const paymentRows = await tx.$queryRaw<
        Array<{ id: string; provider_payment_id: string; captured_amount_paise: bigint }>
      >`
        SELECT id, provider_payment_id, captured_amount_paise
        FROM "payments"
        WHERE order_id = ${input.orderId}::uuid
        ORDER BY captured_at DESC
        LIMIT 1
        FOR UPDATE
      `;
      const payment = paymentRows[0];
      if (!payment) {
        throw new AppError(404, 'NOT_FOUND', 'Captured payment not found for order.');
      }

      const priorRefunds = await tx.refund.aggregate({
        where: {
          paymentId: payment.id,
          status: { in: ['requested', 'submitted', 'succeeded'] },
        },
        _sum: { amountPaise: true },
      });
      const alreadyRefunded = Number(priorRefunds._sum.amountPaise ?? 0);
      if (alreadyRefunded + input.amountPaise > Number(payment.captured_amount_paise)) {
        throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Refund exceeds eligible captured amount.');
      }

      const created = await tx.refund.create({
        data: {
          orderId: input.orderId,
          paymentId: payment.id,
          amountPaise: BigInt(input.amountPaise),
          idempotencyKey,
          reason: input.reason,
          status: 'submitted',
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'refund',
          entityId: created.id,
          action: 'refund.submitted',
          actorId,
          actorRole,
          metadata: { orderId: input.orderId, amountPaise: input.amountPaise },
        },
      });

      return {
        refund: {
          id: created.id,
          orderId: created.orderId,
          paymentId: created.paymentId,
          amountPaise: Number(created.amountPaise),
          providerRefundId: created.providerRefundId,
          status: created.status,
          reason: created.reason,
        },
        providerPaymentId: payment.provider_payment_id,
        shouldSubmit: true,
      };
    });
  },

  async completeRefundSubmission({ refundId, providerRefundId, succeeded, actorId, actorRole }) {
    return runSerializableTx(async (tx) => {
      const updated = await tx.refund.update({
        where: { id: refundId },
        data: {
          status: succeeded ? 'succeeded' : 'failed',
          ...(providerRefundId ? { providerRefundId } : {}),
        },
      });

      if (succeeded) {
        const paymentRows = await tx.$queryRaw<
          Array<{ id: string; captured_amount_paise: bigint }>
        >`
          SELECT id, captured_amount_paise FROM "payments" WHERE id = ${updated.paymentId}::uuid FOR UPDATE
        `;
        const payment = paymentRows[0];
        if (payment) {
          const totalSucceeded = await tx.refund.aggregate({
            where: { paymentId: payment.id, status: 'succeeded' },
            _sum: { amountPaise: true },
          });
          const refundedTotal = Number(totalSucceeded._sum.amountPaise ?? 0);
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status:
                refundedTotal >= Number(payment.captured_amount_paise)
                  ? 'refunded'
                  : 'partially_refunded',
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          entityType: 'refund',
          entityId: updated.id,
          action: succeeded ? 'refund.succeeded' : 'refund.failed',
          actorId,
          actorRole,
          metadata: { providerRefundId },
        },
      });

      return {
        id: updated.id,
        orderId: updated.orderId,
        paymentId: updated.paymentId,
        amountPaise: Number(updated.amountPaise),
        providerRefundId: updated.providerRefundId,
        status: updated.status,
        reason: updated.reason,
      };
    });
  },

  async updateCodRemittance({ remittanceId, input, actorId, actorRole }) {
    return runSerializableTx(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          order_id: string;
          shipment_id: string;
          expected_amount_paise: bigint;
          status: string;
        }>
      >`
        SELECT id, order_id, shipment_id, expected_amount_paise, status
        FROM "cod_remittances"
        WHERE id = ${remittanceId}::uuid
        FOR UPDATE
      `;
      const existing = rows[0];
      if (!existing) {
        throw new AppError(404, 'NOT_FOUND', 'COD remittance record not found.');
      }
      if (existing.status === 'remitted') {
        throw new AppError(409, 'CONFLICT', 'COD remittance is already finalized as remitted.');
      }

      const expected = Number(existing.expected_amount_paise);
      const collected = input.collectedAmountPaise;
      const remitted = input.remittedAmountPaise ?? null;

      let nextStatus: 'collected' | 'remitted' | 'discrepancy';
      if (collected !== expected || (remitted !== null && remitted !== collected)) {
        nextStatus = 'discrepancy';
      } else if (remitted !== null) {
        nextStatus = 'remitted';
      } else {
        nextStatus = 'collected';
      }

      const updated = await tx.codRemittance.update({
        where: { id: remittanceId },
        data: {
          collectedAmountPaise: BigInt(collected),
          remittedAmountPaise: remitted !== null ? BigInt(remitted) : null,
          status: nextStatus,
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'cod_remittance',
          entityId: updated.id,
          action: 'cod_remittance.updated',
          actorId,
          actorRole,
          metadata: { expected, collected, remitted, status: nextStatus },
        },
      });

      return {
        id: updated.id,
        orderId: updated.orderId,
        shipmentId: updated.shipmentId,
        expectedAmountPaise: Number(updated.expectedAmountPaise),
        collectedAmountPaise: Number(updated.collectedAmountPaise),
        remittedAmountPaise:
          updated.remittedAmountPaise !== null ? Number(updated.remittedAmountPaise) : null,
        status: updated.status,
      };
    });
  },
};
