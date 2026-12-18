import 'server-only';
import crypto from 'node:crypto';
import {
  requireAdminWithMfa,
  requireVerifiedUser,
  type IdentityDependencies,
} from '@/modules/identity/identity.service';
import { enqueueNotificationJob, type EnqueueOutboxJobInput } from '@/modules/notifications';
import { razorpayRestClient, type RazorpayClient } from '@/modules/payments/razorpay.client';
import { prismaFulfilmentRepository, type FulfilmentRepository } from './fulfilment.repository';
import type {
  AdminRefundDto,
  AdminRefundInput,
  CancelOrderInput,
  CancelOrderResultDto,
  CodRemittanceDto,
  TransitionShipmentInput,
  UpdateCodRemittanceInput,
} from './fulfilment.types';
import type { ShipmentDto } from './orders.types';

export interface FulfilmentDependencies {
  repository: FulfilmentRepository;
  identityDeps?: IdentityDependencies;
  razorpayClient?: RazorpayClient;
  enqueueNotification?: (input: EnqueueOutboxJobInput) => Promise<void>;
}

const defaultDeps: FulfilmentDependencies = {
  repository: prismaFulfilmentRepository,
  razorpayClient: razorpayRestClient,
};

export async function cancelOwnOrder(
  orderId: string,
  input: CancelOrderInput,
  idempotencyKey: string,
  deps: FulfilmentDependencies = defaultDeps,
): Promise<CancelOrderResultDto> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  const requestHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ orderId, items: input.items }))
    .digest('hex');

  const { result, refundSubmission } = await deps.repository.cancelOrderItems({
    userId: auth.userId,
    orderId,
    input,
    idempotencyKey,
    requestHash,
  });

  if (refundSubmission) {
    const client = deps.razorpayClient ?? razorpayRestClient;
    try {
      const providerRes = await client.createRefund({
        providerPaymentId: refundSubmission.providerPaymentId,
        amountPaise: refundSubmission.amountPaise,
        receipt: refundSubmission.refundId,
      });
      await deps.repository.completeRefundSubmission({
        refundId: refundSubmission.refundId,
        providerRefundId: providerRes.providerRefundId,
        succeeded: true,
        actorId: auth.userId,
        actorRole: auth.role,
      });
    } catch (error) {
      await deps.repository.completeRefundSubmission({
        refundId: refundSubmission.refundId,
        providerRefundId: null,
        succeeded: false,
        actorId: auth.userId,
        actorRole: auth.role,
      });
      throw error;
    }
  }

  const enqueue = deps.enqueueNotification ?? enqueueNotificationJob;
  try {
    await enqueue({
      type: 'order.cancelled',
      dedupeKey: `order.cancelled:${orderId}:${idempotencyKey}`,
      payload: {
        orderId,
        userId: auth.userId,
        orderStatus: result.orderStatus,
        refundId: result.refundId,
        refundAmountPaise: result.refundedAmountPaise,
      },
    });
  } catch {
    // Outbox/email outage must never fail cancellation (T13).
  }

  return result;
}

export async function transitionShipmentForAdmin(
  shipmentId: string,
  input: TransitionShipmentInput,
  deps: FulfilmentDependencies = defaultDeps,
): Promise<ShipmentDto> {
  const admin = await requireAdminWithMfa(deps.identityDeps);
  const shipment = await deps.repository.transitionShipment({
    shipmentId,
    input,
    actorId: admin.userId,
    actorRole: admin.role,
  });

  if (shipment.status === 'dispatched' || shipment.status === 'delivered') {
    const enqueue = deps.enqueueNotification ?? enqueueNotificationJob;
    try {
      await enqueue({
        type: `shipment.${shipment.status}`,
        dedupeKey: `shipment.${shipment.status}:${shipment.id}`,
        payload: {
          shipmentId: shipment.id,
          status: shipment.status,
          courier: shipment.courier,
          trackingNumber: shipment.trackingNumber,
        },
      });
    } catch {
      // Outbox/email outage must never fail shipment transition (T13).
    }
  }

  return shipment;
}

export async function issueAdminRefund(
  input: AdminRefundInput,
  idempotencyKey: string,
  deps: FulfilmentDependencies = defaultDeps,
): Promise<AdminRefundDto> {
  const admin = await requireAdminWithMfa(deps.identityDeps);
  const { refund, providerPaymentId, shouldSubmit } = await deps.repository.createRefundRequest({
    input,
    idempotencyKey,
    actorId: admin.userId,
    actorRole: admin.role,
  });

  if (!shouldSubmit) {
    return refund;
  }

  const client = deps.razorpayClient ?? razorpayRestClient;
  try {
    const providerResult = await client.createRefund({
      providerPaymentId,
      amountPaise: refund.amountPaise,
      receipt: refund.id,
    });
    const completed = await deps.repository.completeRefundSubmission({
      refundId: refund.id,
      providerRefundId: providerResult.providerRefundId,
      succeeded: true,
      actorId: admin.userId,
      actorRole: admin.role,
    });

    const enqueue = deps.enqueueNotification ?? enqueueNotificationJob;
    try {
      await enqueue({
        type: 'refund.succeeded',
        dedupeKey: `refund.succeeded:${completed.id}`,
        payload: {
          refundId: completed.id,
          orderId: completed.orderId,
          amountPaise: completed.amountPaise,
        },
      });
    } catch {
      // Outbox/email outage must never fail admin refund (T13).
    }

    return completed;
  } catch (error) {
    await deps.repository.completeRefundSubmission({
      refundId: refund.id,
      providerRefundId: null,
      succeeded: false,
      actorId: admin.userId,
      actorRole: admin.role,
    });
    throw error;
  }
}

export async function updateCodRemittanceForAdmin(
  remittanceId: string,
  input: UpdateCodRemittanceInput,
  deps: FulfilmentDependencies = defaultDeps,
): Promise<CodRemittanceDto> {
  const admin = await requireAdminWithMfa(deps.identityDeps);
  return deps.repository.updateCodRemittance({
    remittanceId,
    input,
    actorId: admin.userId,
    actorRole: admin.role,
  });
}
