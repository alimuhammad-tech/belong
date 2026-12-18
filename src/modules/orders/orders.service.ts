import 'server-only';
import crypto from 'node:crypto';
import { AppError } from '@/lib/api-error';
import {
  requireVerifiedUser,
  type IdentityDependencies,
} from '@/modules/identity/identity.service';
import { razorpayRestClient, type RazorpayClient } from '@/modules/payments/razorpay.client';
import { enqueueNotificationJob, type EnqueueOutboxJobInput } from '@/modules/notifications';
import { prismaOrdersRepository, type OrdersRepository } from './orders.repository';
import type { CreateOrderInput, OrderDto, PaginatedOrdersDto } from './orders.types';

export interface OrdersDependencies {
  repository: OrdersRepository;
  identityDeps?: IdentityDependencies;
  razorpayClient?: RazorpayClient;
  enqueueNotification?: (input: EnqueueOutboxJobInput) => Promise<void>;
}

const defaultDeps: OrdersDependencies = {
  repository: prismaOrdersRepository,
  razorpayClient: razorpayRestClient,
};

export async function createCheckoutOrder(
  input: CreateOrderInput,
  idempotencyKey: string,
  deps: OrdersDependencies = defaultDeps,
): Promise<OrderDto> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  const requestHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ quoteId: input.quoteId, paymentMethod: input.paymentMethod }))
    .digest('hex');

  const order = await deps.repository.createOrderFromQuote({
    userId: auth.userId,
    input,
    idempotencyKey,
    requestHash,
  });

  // External Razorpay order creation happens outside the DB transaction (DATABASE_DESIGN.md).
  if (order.paymentMethod === 'online' && !order.paymentInitiation) {
    const client = deps.razorpayClient ?? razorpayRestClient;
    const { providerOrderId } = await client.createOrder({
      amountPaise: order.totalPaise,
      currency: 'INR',
      receipt: order.orderNumber,
    });
    return deps.repository.attachPaymentAttempt({
      orderId: order.id,
      providerOrderId,
      amountPaise: order.totalPaise,
    });
  }

  if (order.paymentMethod === 'cod' && order.status === 'confirmed') {
    const enqueue = deps.enqueueNotification ?? enqueueNotificationJob;
    try {
      await enqueue({
        type: 'order.confirmed',
        dedupeKey: `order.confirmed:${order.id}`,
        payload: {
          orderId: order.id,
          paymentMethod: order.paymentMethod,
        },
      });
    } catch {
      // Outbox/email outage must never lose or fail a confirmed order (T13).
    }
  }

  return order;
}

export async function listOwnOrders(
  limit: number = 20,
  cursor?: string,
  deps: OrdersDependencies = defaultDeps,
): Promise<PaginatedOrdersDto> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  const boundedLimit = Math.min(Math.max(1, Math.trunc(limit)), 50);
  return deps.repository.listOrdersForUser(auth.userId, boundedLimit, cursor);
}

export async function getOwnOrderById(
  orderId: string,
  deps: OrdersDependencies = defaultDeps,
): Promise<OrderDto> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  const order = await deps.repository.findOrderByIdForUser(auth.userId, orderId);
  if (!order) {
    throw new AppError(404, 'NOT_FOUND', 'Order not found.');
  }
  return order;
}
