import 'server-only';
import { Prisma } from '@/generated/prisma/client';
import { AppError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import type { PaymentVerificationResult } from './payments.types';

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

export interface PaymentsRepository {
  findOwnedAttempt(
    userId: string,
    orderId: string,
    providerOrderId: string,
  ): Promise<{ attemptId: string; amountPaise: number; currency: string } | null>;
  recordCapturedPayment(params: {
    providerOrderId: string;
    providerPaymentId: string;
    amountPaise: number;
    currency: string;
  }): Promise<PaymentVerificationResult>;
  insertWebhookEvent(params: {
    provider: string;
    eventId: string;
    eventType: string;
    payloadHash: string;
  }): Promise<{ id: string; duplicate: boolean }>;
  markWebhookEvent(
    id: string,
    state: 'processed' | 'ignored' | 'failed',
    errorMessage?: string,
  ): Promise<void>;
}

export const prismaPaymentsRepository: PaymentsRepository = {
  async findOwnedAttempt(userId, orderId, providerOrderId) {
    const db = getDb();
    const attempt = await db.paymentAttempt.findFirst({
      where: {
        orderId,
        providerOrderId,
        order: { userId },
      },
      select: { id: true, amountPaise: true, currency: true },
    });
    if (!attempt) {
      return null;
    }
    return {
      attemptId: attempt.id,
      amountPaise: Number(attempt.amountPaise),
      currency: attempt.currency,
    };
  },

  async recordCapturedPayment({ providerOrderId, providerPaymentId, amountPaise, currency }) {
    const db = getDb();
    let attemptCount = 0;

    while (true) {
      try {
        return await db.$transaction(
          async (tx) => {
            const existingPayment = await tx.payment.findUnique({
              where: { providerPaymentId },
              include: { order: { select: { id: true, status: true } } },
            });
            if (existingPayment) {
              return {
                orderId: existingPayment.orderId,
                orderStatus: existingPayment.order.status,
                paymentStatus: 'already_captured' as const,
              };
            }

            const attemptRows = await tx.$queryRaw<
              Array<{ id: string; order_id: string; amount_paise: bigint; currency: string }>
            >`
              SELECT id, order_id, amount_paise, currency
              FROM "payment_attempts"
              WHERE provider_order_id = ${providerOrderId}
              FOR UPDATE
            `;
            const attempt = attemptRows[0];
            if (!attempt) {
              throw new AppError(404, 'NOT_FOUND', 'Payment attempt not found.');
            }
            if (currency !== 'INR' || attempt.currency !== 'INR') {
              throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Invalid payment currency.');
            }
            if (Number(attempt.amount_paise) !== amountPaise) {
              throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Captured amount mismatch.');
            }

            const orderRows = await tx.$queryRaw<
              Array<{ id: string; user_id: string; status: string }>
            >`
              SELECT id, user_id, status
              FROM "orders"
              WHERE id = ${attempt.order_id}::uuid
              FOR UPDATE
            `;
            const order = orderRows[0];
            if (!order) {
              throw new AppError(404, 'NOT_FOUND', 'Order not found.');
            }

            await tx.payment.create({
              data: {
                attemptId: attempt.id,
                orderId: order.id,
                providerPaymentId,
                capturedAmountPaise: BigInt(amountPaise),
                currency: 'INR',
                status: 'captured',
              },
            });

            await tx.paymentAttempt.update({
              where: { id: attempt.id },
              data: { status: 'captured' },
            });

            // Guard order.status: never confirm a cancelled/fulfilled/already-confirmed order.
            if (order.status !== 'pending_payment') {
              await tx.order.update({ where: { id: order.id }, data: { status: 'exception' } });
              await tx.statusHistory.create({
                data: {
                  entityType: 'order',
                  entityId: order.id,
                  fromStatus: order.status,
                  toStatus: 'exception',
                  reason: 'payment_captured_on_non_pending_order',
                },
              });
              return {
                orderId: order.id,
                orderStatus: 'exception',
                paymentStatus: 'exception' as const,
              };
            }

            const reservations = await tx.$queryRaw<
              Array<{
                id: string;
                variant_id: string;
                batch_id: string | null;
                qty: number;
                state: string;
              }>
            >`
              SELECT id, variant_id, batch_id, qty, state
              FROM "reservations"
              WHERE reference_id = ${order.id}::uuid
              ORDER BY variant_id ASC, batch_id ASC NULLS FIRST
              FOR UPDATE
            `;

            const hasExpired = reservations.some((r) => r.state === 'expired');

            if (!hasExpired) {
              // Lock inventory/batches deterministically before updating.
              for (const r of reservations) {
                if (r.state !== 'active') continue;
                if (r.batch_id) {
                  await tx.$queryRaw`SELECT id FROM "preorder_batches" WHERE id = ${r.batch_id}::uuid FOR UPDATE`;
                  await tx.$executeRaw`
                    UPDATE "preorder_batches"
                    SET "reserved" = "reserved" - ${r.qty}, "allocated" = "allocated" + ${r.qty}, "updated_at" = now()
                    WHERE id = ${r.batch_id}::uuid
                  `;
                } else {
                  await tx.$queryRaw`SELECT variant_id FROM "inventory" WHERE variant_id = ${r.variant_id}::uuid FOR UPDATE`;
                  await tx.$executeRaw`
                    UPDATE "inventory"
                    SET "reserved" = "reserved" - ${r.qty}, "allocated" = "allocated" + ${r.qty}, "updated_at" = now()
                    WHERE variant_id = ${r.variant_id}::uuid
                  `;
                }
                await tx.reservation.update({ where: { id: r.id }, data: { state: 'allocated' } });
              }
            } else {
              // Pass 1: Lock and validate ALL expired reservations before mutating any row (T10).
              let stockExhausted = false;
              const toAllocate: typeof reservations = [];

              for (const r of reservations) {
                if (r.state === 'allocated') continue;
                if (r.batch_id) {
                  const bRows = await tx.$queryRaw<
                    Array<{
                      capacity: number;
                      reserved: number;
                      allocated: number;
                      is_active: boolean;
                    }>
                  >`
                    SELECT capacity, reserved, allocated, is_active
                    FROM "preorder_batches"
                    WHERE id = ${r.batch_id}::uuid
                    FOR UPDATE
                  `;
                  const b = bRows[0];
                  if (!b || !b.is_active || b.capacity - b.reserved - b.allocated < r.qty) {
                    stockExhausted = true;
                    break;
                  }
                } else {
                  const iRows = await tx.$queryRaw<
                    Array<{ on_hand: number; reserved: number; allocated: number }>
                  >`
                    SELECT on_hand, reserved, allocated
                    FROM "inventory"
                    WHERE variant_id = ${r.variant_id}::uuid
                    FOR UPDATE
                  `;
                  const inv = iRows[0];
                  if (!inv || inv.on_hand - inv.reserved - inv.allocated < r.qty) {
                    stockExhausted = true;
                    break;
                  }
                }
                toAllocate.push(r);
              }

              if (stockExhausted) {
                await tx.order.update({ where: { id: order.id }, data: { status: 'exception' } });
                await tx.statusHistory.create({
                  data: {
                    entityType: 'order',
                    entityId: order.id,
                    fromStatus: order.status,
                    toStatus: 'exception',
                    reason: 'late_capture_stock_exhausted',
                  },
                });
                return {
                  orderId: order.id,
                  orderStatus: 'exception',
                  paymentStatus: 'exception' as const,
                };
              }

              // Pass 2: Mutate only after all items are verified available.
              for (const r of toAllocate) {
                if (r.batch_id) {
                  await tx.$executeRaw`
                    UPDATE "preorder_batches"
                    SET "allocated" = "allocated" + ${r.qty}, "updated_at" = now()
                    WHERE id = ${r.batch_id}::uuid
                  `;
                } else {
                  await tx.$executeRaw`
                    UPDATE "inventory"
                    SET "allocated" = "allocated" + ${r.qty}, "updated_at" = now()
                    WHERE variant_id = ${r.variant_id}::uuid
                  `;
                }
                await tx.reservation.update({ where: { id: r.id }, data: { state: 'allocated' } });
              }
            }

            await tx.order.update({ where: { id: order.id }, data: { status: 'confirmed' } });
            await tx.shipment.updateMany({
              where: { orderId: order.id, mode: 'ready' },
              data: { status: 'ready' },
            });
            await tx.couponRedemption.updateMany({
              where: { orderId: order.id, state: 'reserved' },
              data: { state: 'confirmed' },
            });
            await tx.cartItem.deleteMany({ where: { cart: { userId: order.user_id } } });
            await tx.statusHistory.create({
              data: {
                entityType: 'order',
                entityId: order.id,
                fromStatus: order.status,
                toStatus: 'confirmed',
                reason: 'Payment captured',
              },
            });

            return {
              orderId: order.id,
              orderStatus: 'confirmed',
              paymentStatus: 'captured' as const,
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        attemptCount += 1;
        if (attemptCount >= 4 || !isRetryablePgError(error)) {
          throw error;
        }
        await new Promise((r) => setTimeout(r, 15 * attemptCount));
      }
    }
  },

  async insertWebhookEvent({ provider, eventId, eventType, payloadHash }) {
    const db = getDb();
    try {
      const created = await db.webhookEvent.create({
        data: {
          provider,
          eventId,
          eventType,
          payloadHash,
          processingState: 'received',
        },
        select: { id: true },
      });
      return { id: created.id, duplicate: false };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await db.webhookEvent.findUnique({
          where: { provider_eventId: { provider, eventId } },
          select: { id: true, processingState: true },
        });
        if (
          !existing ||
          existing.processingState === 'processed' ||
          existing.processingState === 'ignored'
        ) {
          return { id: '', duplicate: true };
        }
        // Allow retry when a previous attempt failed.
        await db.webhookEvent.update({
          where: { id: existing.id },
          data: { processingState: 'received', errorMessage: null },
        });
        return { id: existing.id, duplicate: false };
      }
      throw error;
    }
  },

  async markWebhookEvent(id, state, errorMessage) {
    const db = getDb();
    await db.webhookEvent.update({
      where: { id },
      data: {
        processingState: state,
        processedAt: new Date(),
        ...(errorMessage ? { errorMessage } : {}),
      },
    });
  },
};
