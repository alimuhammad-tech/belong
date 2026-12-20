import 'server-only';
import crypto from 'node:crypto';
import { Prisma } from '@/generated/prisma/client';
import { AppError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import { isRetryablePgError } from '@/lib/db-retry';
import { buildShipmentsAndTotals } from '@/modules/checkout/checkout.service';
import type { QuoteShipmentDto } from '@/modules/checkout/checkout.types';
import { resolveShippingRateForPin } from '@/modules/shipping/shipping.service';
import { COD_MAX_ORDER_PAISE, COD_MIN_ORDER_PAISE } from '@/modules/shipping/shipping.types';
import type { CreateOrderInput, OrderDto, PaginatedOrdersDto } from './orders.types';

// Retry helper imported from @/lib/db-retry

const orderInclude = {
  items: true,
  shipments: true,
  paymentAttempts: { orderBy: { createdAt: 'desc' as const }, take: 1 },
  payments: { orderBy: { capturedAt: 'desc' as const }, take: 1 },
};

type OrderWithRelations = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

function toOrderDto(row: OrderWithRelations): OrderDto {
  const latestAttempt = row.paymentAttempts[0];
  const latestPayment = row.payments[0];
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    currency: row.currency,
    paymentMethod: row.paymentMethod,
    status: row.status,
    subtotalPaise: Number(row.subtotalPaise),
    discountPaise: Number(row.discountPaise),
    shippingPaise: Number(row.shippingPaise),
    taxPaise: Number(row.taxPaise),
    totalPaise: Number(row.totalPaise),
    addressSnapshot: (row.addressSnapshot as Record<string, string | null>) ?? {},
    items: row.items.map((i) => ({
      id: i.id,
      variantId: i.variantId,
      sku: i.skuSnapshot,
      title: i.titleSnapshot,
      unitPricePaise: Number(i.unitPricePaise),
      discountPaise: Number(i.discountPaise),
      taxPaise: Number(i.taxPaise),
      qty: i.qty,
      cancelledQty: i.cancelledQty,
    })),
    shipments: row.shipments.map((s) => ({
      id: s.id,
      mode: s.mode,
      batchId: s.batchId,
      feePaise: Number(s.feePaise),
      status: s.status,
      courier: s.courier,
      trackingNumber: s.trackingNumber,
    })),
    paymentSummary: latestPayment
      ? {
          status: latestPayment.status,
          capturedAmountPaise: Number(latestPayment.capturedAmountPaise),
          currency: latestPayment.currency,
          capturedAt: latestPayment.capturedAt.toISOString(),
        }
      : null,
    ...(row.paymentMethod === 'online' && latestAttempt
      ? {
          paymentInitiation: {
            provider: 'razorpay',
            providerOrderId: latestAttempt.providerOrderId,
            amountPaise: Number(latestAttempt.amountPaise),
            currency: latestAttempt.currency,
          },
        }
      : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

function shipmentsMatchQuote(quoted: QuoteShipmentDto[], recomputed: QuoteShipmentDto[]): boolean {
  if (quoted.length !== recomputed.length) return false;
  for (let i = 0; i < quoted.length; i += 1) {
    const q = quoted[i]!;
    const r = recomputed[i]!;
    if (
      q.mode !== r.mode ||
      q.batchId !== r.batchId ||
      q.shippingFeePaise !== r.shippingFeePaise ||
      q.items.length !== r.items.length
    ) {
      return false;
    }
    for (let j = 0; j < q.items.length; j += 1) {
      const qi = q.items[j]!;
      const ri = r.items[j]!;
      if (
        qi.variantId !== ri.variantId ||
        qi.sku !== ri.sku ||
        qi.qty !== ri.qty ||
        qi.unitPricePaise !== ri.unitPricePaise
      ) {
        return false;
      }
    }
  }
  return true;
}

export interface OrdersRepository {
  createOrderFromQuote(params: {
    userId: string;
    input: CreateOrderInput;
    idempotencyKey: string;
    requestHash: string;
  }): Promise<OrderDto>;
  attachPaymentAttempt(params: {
    orderId: string;
    providerOrderId: string;
    amountPaise: number;
  }): Promise<OrderDto>;
  listOrdersForUser(userId: string, limit: number, cursor?: string): Promise<PaginatedOrdersDto>;
  findOrderByIdForUser(userId: string, orderId: string): Promise<OrderDto | null>;
}

export const prismaOrdersRepository: OrdersRepository = {
  async createOrderFromQuote({ userId, input, idempotencyKey, requestHash }) {
    const db = getDb();
    const preAddress = await db.checkoutQuote.findFirst({
      where: { id: input.quoteId, userId },
      select: { addressId: true },
    });
    const addrForShipping = preAddress
      ? await db.address.findFirst({
          where: { id: preAddress.addressId, userId },
          select: { postalCode: true },
        })
      : null;
    const preShippingRate = addrForShipping
      ? await resolveShippingRateForPin(addrForShipping.postalCode, undefined, new Date())
      : null;

    let attempt = 0;

    while (true) {
      try {
        return await db.$transaction(
          async (tx) => {
            const existingOrder = await tx.order.findUnique({
              where: { userId_idempotencyKey: { userId, idempotencyKey } },
              include: orderInclude,
            });
            if (existingOrder) {
              if (existingOrder.requestHash !== requestHash) {
                throw new AppError(
                  409,
                  'CONFLICT',
                  'Idempotency-Key reused with different payload.',
                );
              }
              return toOrderDto(existingOrder);
            }

            const quote = await tx.checkoutQuote.findFirst({
              where: { id: input.quoteId, userId },
            });
            if (!quote) {
              throw new AppError(404, 'NOT_FOUND', 'Checkout quote not found.');
            }
            const now = new Date();
            if (quote.expiresAt <= now) {
              throw new AppError(409, 'CONFLICT', 'Checkout quote has expired.');
            }

            const address = await tx.address.findFirst({
              where: { id: quote.addressId, userId },
            });
            if (!address) {
              throw new AppError(409, 'CONFLICT', 'Selected shipping address no longer exists.');
            }

            const shippingRate =
              preShippingRate ??
              (await resolveShippingRateForPin(address.postalCode, undefined, now));

            const cart = await tx.cart.findFirst({
              where: { id: quote.cartId, userId },
              include: {
                items: {
                  orderBy: { createdAt: 'asc' },
                  include: { variant: { include: { product: true } }, batch: true },
                },
              },
            });
            if (!cart || cart.items.length === 0) {
              throw new AppError(409, 'CONFLICT', 'Cart is empty or has changed.');
            }

            const hasPreorder = cart.items.some((i) => i.fulfilmentMode === 'preorder');
            if (input.paymentMethod === 'cod' && hasPreorder) {
              throw new AppError(
                422,
                'UNPROCESSABLE_ENTITY',
                'Cash on Delivery is not available for pre-order or mixed carts.',
              );
            }

            const cartItemsDto = cart.items.map((row) => {
              if (row.variant.product.status !== 'published') {
                throw new AppError(409, 'CONFLICT', 'An item in your cart is no longer published.');
              }
              const unitPricePaise = Number(row.variant.pricePaise);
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
              };
            });

            let couponRecord = null;
            if (quote.couponCode) {
              const coupon = await tx.coupon.findUnique({
                where: { code: quote.couponCode },
                include: {
                  _count: {
                    select: {
                      redemptions: { where: { state: { in: ['reserved', 'confirmed'] } } },
                    },
                  },
                },
              });
              if (!coupon) {
                throw new AppError(409, 'CONFLICT', 'Coupon is no longer valid.');
              }
              couponRecord = {
                id: coupon.id,
                code: coupon.code,
                discountType: coupon.discountType,
                discountValue: Number(coupon.discountValue),
                minSubtotalPaise: Number(coupon.minSubtotalPaise),
                maxDiscountPaise:
                  coupon.maxDiscountPaise !== null ? Number(coupon.maxDiscountPaise) : null,
                maxRedemptions: coupon.maxRedemptions,
                usedCount: coupon._count.redemptions,
                validFrom: coupon.validFrom,
                validUntil: coupon.validUntil,
                isActive: coupon.isActive,
              };
            }

            const recomputed = buildShipmentsAndTotals({
              items: cartItemsDto,
              shippingFeePaise: shippingRate.feePaise,
              coupon: couponRecord,
              now,
            });
            const quotedShipments = quote.shipmentsSnapshot as unknown as QuoteShipmentDto[];

            if (
              recomputed.totals.totalPaise !== Number(quote.totalPaise) ||
              recomputed.totals.subtotalPaise !== Number(quote.subtotalPaise) ||
              recomputed.totals.shippingPaise !== Number(quote.shippingPaise) ||
              recomputed.totals.discountPaise !== Number(quote.discountPaise) ||
              !shipmentsMatchQuote(quotedShipments, recomputed.shipments)
            ) {
              throw new AppError(409, 'CONFLICT', 'Quote is stale; please refresh quote.');
            }

            const orderId = crypto.randomUUID();
            const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
            const orderNumber = `BLG-${Date.now().toString(36).toUpperCase()}-${randomHex}`;
            const isCod = input.paymentMethod === 'cod';
            if (
              isCod &&
              (recomputed.totals.totalPaise < COD_MIN_ORDER_PAISE ||
                recomputed.totals.totalPaise > COD_MAX_ORDER_PAISE)
            ) {
              throw new AppError(
                422,
                'UNPROCESSABLE_ENTITY',
                'Cash on Delivery is available for orders between ₹499 and ₹5,000. Orders above ₹5,000 must be prepaid online.',
              );
            }
            const reservationExpiry = new Date(now.getTime() + 15 * 60 * 1000);

            const sortedItems = [...cart.items].sort((a, b) => {
              const vCmp = a.variantId.localeCompare(b.variantId);
              if (vCmp !== 0) return vCmp;
              return (a.batchId ?? '').localeCompare(b.batchId ?? '');
            });

            for (let idx = 0; idx < sortedItems.length; idx += 1) {
              const item = sortedItems[idx]!;
              if (item.fulfilmentMode === 'preorder') {
                const bRows = await tx.$queryRaw<
                  Array<{
                    id: string;
                    capacity: number;
                    reserved: number;
                    allocated: number;
                    is_active: boolean;
                  }>
                >`
                  SELECT id, capacity, reserved, allocated, is_active
                  FROM "preorder_batches"
                  WHERE id = ${item.batchId}::uuid
                  FOR UPDATE
                `;
                const batch = bRows[0];
                if (
                  !batch ||
                  !batch.is_active ||
                  batch.capacity - batch.reserved - batch.allocated < item.qty
                ) {
                  throw new AppError(409, 'CONFLICT', 'Insufficient pre-order capacity.');
                }
                await tx.$executeRaw`
                  UPDATE "preorder_batches"
                  SET "reserved" = "reserved" + ${item.qty}, "updated_at" = now()
                  WHERE id = ${batch.id}::uuid
                `;
              } else {
                const iRows = await tx.$queryRaw<
                  Array<{
                    variant_id: string;
                    on_hand: number;
                    reserved: number;
                    allocated: number;
                  }>
                >`
                  SELECT variant_id, on_hand, reserved, allocated
                  FROM "inventory"
                  WHERE variant_id = ${item.variantId}::uuid
                  FOR UPDATE
                `;
                const inv = iRows[0];
                if (!inv || inv.on_hand - inv.reserved - inv.allocated < item.qty) {
                  throw new AppError(409, 'CONFLICT', 'Insufficient ready stock.');
                }
                if (isCod) {
                  await tx.$executeRaw`
                    UPDATE "inventory"
                    SET "allocated" = "allocated" + ${item.qty}, "updated_at" = now()
                    WHERE variant_id = ${item.variantId}::uuid
                  `;
                } else {
                  await tx.$executeRaw`
                    UPDATE "inventory"
                    SET "reserved" = "reserved" + ${item.qty}, "updated_at" = now()
                    WHERE variant_id = ${item.variantId}::uuid
                  `;
                }
              }

              await tx.reservation.create({
                data: {
                  referenceId: orderId,
                  variantId: item.variantId,
                  batchId: item.batchId,
                  qty: item.qty,
                  expiresAt: reservationExpiry,
                  state: isCod ? 'allocated' : 'active',
                  idempotencyKey: `order:${orderId}:${idx}`,
                },
              });
            }

            if (couponRecord) {
              await tx.couponRedemption.create({
                data: {
                  couponId: couponRecord.id,
                  userId,
                  orderId,
                  state: isCod ? 'confirmed' : 'reserved',
                },
              });
            }

            await tx.order.create({
              data: {
                id: orderId,
                userId,
                orderNumber,
                currency: 'INR',
                paymentMethod: input.paymentMethod,
                subtotalPaise: quote.subtotalPaise,
                discountPaise: quote.discountPaise,
                shippingPaise: quote.shippingPaise,
                taxPaise: quote.taxPaise,
                totalPaise: quote.totalPaise,
                addressSnapshot: {
                  recipientName: address.recipientName,
                  line1: address.line1,
                  line2: address.line2,
                  city: address.city,
                  state: address.state,
                  postalCode: address.postalCode,
                  countryCode: address.countryCode,
                },
                status: isCod ? 'confirmed' : 'pending_payment',
                idempotencyKey,
                requestHash,
              },
            });

            // Allocate discount proportionally across items for immutable OrderItem snapshots (S09).
            const totalDiscount = Number(quote.discountPaise);
            const totalSubtotal = Number(quote.subtotalPaise);
            let remainingDiscount = totalDiscount;

            const orderItemByVariantMode = new Map<string, string>();
            for (let i = 0; i < cartItemsDto.length; i += 1) {
              const item = cartItemsDto[i]!;
              const isLast = i === cartItemsDto.length - 1;
              const itemDiscount =
                totalDiscount > 0 && totalSubtotal > 0
                  ? isLast
                    ? remainingDiscount
                    : Math.floor((totalDiscount * item.lineTotalPaise) / totalSubtotal)
                  : 0;
              remainingDiscount -= itemDiscount;

              const createdItem = await tx.orderItem.create({
                data: {
                  orderId,
                  variantId: item.variantId,
                  skuSnapshot: item.sku,
                  titleSnapshot: `${item.productTitle} — ${item.variantTitle}`,
                  unitPricePaise: BigInt(item.unitPricePaise),
                  discountPaise: BigInt(itemDiscount),
                  taxPaise: BigInt(0),
                  qty: item.qty,
                },
              });
              orderItemByVariantMode.set(
                `${item.variantId}:${item.mode}:${item.batchId ?? ''}`,
                createdItem.id,
              );
            }

            for (let sIdx = 0; sIdx < recomputed.shipments.length; sIdx += 1) {
              const shipment = recomputed.shipments[sIdx]!;
              const createdShipment = await tx.shipment.create({
                data: {
                  orderId,
                  mode: shipment.mode,
                  batchId: shipment.batchId,
                  feePaise: BigInt(shipment.shippingFeePaise),
                  status: isCod ? 'ready' : 'awaiting_stock',
                  dispatchEstimate: shipment.dispatchDate ? new Date(shipment.dispatchDate) : null,
                },
              });

              for (const sItem of shipment.items) {
                const oiId = orderItemByVariantMode.get(
                  `${sItem.variantId}:${shipment.mode}:${shipment.batchId ?? ''}`,
                );
                if (oiId) {
                  await tx.shipmentItem.create({
                    data: {
                      shipmentId: createdShipment.id,
                      orderItemId: oiId,
                      qty: sItem.qty,
                    },
                  });
                }
              }

              if (isCod && sIdx === 0) {
                await tx.codRemittance.create({
                  data: {
                    orderId,
                    shipmentId: createdShipment.id,
                    expectedAmountPaise: quote.totalPaise,
                    status: 'pending_collection',
                  },
                });
              }
            }

            if (isCod) {
              await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
            }

            await tx.statusHistory.create({
              data: {
                entityType: 'order',
                entityId: orderId,
                fromStatus: null,
                toStatus: isCod ? 'confirmed' : 'pending_payment',
                actorId: userId,
                reason: isCod ? 'COD order confirmed' : 'Online order awaiting payment',
              },
            });

            const fullOrder = await tx.order.findUniqueOrThrow({
              where: { id: orderId },
              include: orderInclude,
            });
            return toOrderDto(fullOrder);
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        attempt += 1;
        if (attempt >= 4 || !isRetryablePgError(error)) {
          throw error;
        }
        await new Promise((r) => setTimeout(r, 15 * attempt));
      }
    }
  },

  async attachPaymentAttempt({ orderId, providerOrderId, amountPaise }) {
    const db = getDb();
    await db.paymentAttempt.create({
      data: {
        orderId,
        provider: 'razorpay',
        providerOrderId,
        amountPaise: BigInt(amountPaise),
        currency: 'INR',
        status: 'created',
      },
    });
    const updated = await db.order.findUniqueOrThrow({
      where: { id: orderId },
      include: orderInclude,
    });
    return toOrderDto(updated);
  },

  async listOrdersForUser(userId, limit, cursor) {
    const db = getDb();
    const rows = await db.order.findMany({
      where: { userId },
      include: orderInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced.at(-1);

    return {
      items: sliced.map(toOrderDto),
      nextCursor: hasMore && last ? last.id : null,
    };
  },

  async findOrderByIdForUser(userId, orderId) {
    const db = getDb();
    const row = await db.order.findFirst({
      where: { id: orderId, userId },
      include: orderInclude,
    });
    return row ? toOrderDto(row) : null;
  },
};
