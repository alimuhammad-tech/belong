import 'server-only';
import crypto from 'node:crypto';
import { AppError } from '@/lib/api-error';
import { getServerEnv } from '@/lib/env';
import {
  requireVerifiedUser,
  type IdentityDependencies,
} from '@/modules/identity/identity.service';
import { enqueueNotificationJob, type EnqueueOutboxJobInput } from '@/modules/notifications';
import { verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } from './payments.crypto';
import { prismaPaymentsRepository, type PaymentsRepository } from './payments.repository';
import {
  razorpayWebhookPayloadSchema,
  type PaymentVerificationResult,
  type VerifyPaymentInput,
} from './payments.types';
import { razorpayRestClient, type RazorpayClient } from './razorpay.client';

export interface PaymentsDependencies {
  repository: PaymentsRepository;
  identityDeps?: IdentityDependencies;
  razorpayClient?: RazorpayClient;
  getKeySecret?: () => string | undefined;
  getWebhookSecret?: () => string | undefined;
  enqueueNotification?: (input: EnqueueOutboxJobInput) => Promise<void>;
}

const defaultDeps: PaymentsDependencies = {
  repository: prismaPaymentsRepository,
  razorpayClient: razorpayRestClient,
  getKeySecret: () => getServerEnv().RAZORPAY_KEY_SECRET,
  getWebhookSecret: () => getServerEnv().RAZORPAY_WEBHOOK_SECRET,
};

/**
 * Verifies Razorpay signature AND confirms captured status/amount/currency with Razorpay API (T08–T10).
 */
export async function verifyClientPayment(
  input: VerifyPaymentInput,
  deps: PaymentsDependencies = defaultDeps,
): Promise<PaymentVerificationResult> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  const secret = (deps.getKeySecret ?? defaultDeps.getKeySecret!)();
  if (!secret) {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Payment verification is not configured.');
  }

  const attempt = await deps.repository.findOwnedAttempt(
    auth.userId,
    input.orderId,
    input.razorpayOrderId,
  );
  if (!attempt) {
    throw new AppError(404, 'NOT_FOUND', 'Payment attempt not found.');
  }

  const valid = verifyRazorpayPaymentSignature({
    razorpayOrderId: input.razorpayOrderId,
    razorpayPaymentId: input.razorpayPaymentId,
    razorpaySignature: input.razorpaySignature,
    secret,
  });
  if (!valid) {
    throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Invalid payment signature.');
  }

  // Confirm live/sandbox payment status, amount, and currency with Razorpay outside DB tx (S08 / T08).
  const client = deps.razorpayClient ?? razorpayRestClient;
  const providerPayment = await client.fetchPayment(input.razorpayPaymentId);
  if (
    providerPayment.status !== 'captured' ||
    providerPayment.orderId !== input.razorpayOrderId ||
    providerPayment.currency !== 'INR' ||
    providerPayment.amountPaise !== attempt.amountPaise
  ) {
    throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Payment is not captured or details mismatch.');
  }

  const result = await deps.repository.recordCapturedPayment({
    providerOrderId: input.razorpayOrderId,
    providerPaymentId: input.razorpayPaymentId,
    amountPaise: providerPayment.amountPaise,
    currency: providerPayment.currency,
  });

  if (result.orderStatus === 'confirmed') {
    const enqueue = deps.enqueueNotification ?? enqueueNotificationJob;
    try {
      await enqueue({
        type: 'order.confirmed',
        dedupeKey: `order.confirmed:${result.orderId}`,
        payload: {
          orderId: result.orderId,
          paymentMethod: 'online',
        },
      });
    } catch {
      // Outbox/email outage must never fail payment confirmation (T13).
    }
  }

  return result;
}

/**
 * Verifies Razorpay raw-body webhook signature, persists durable receipt, and processes idempotently (T08–T10).
 */
export async function processRazorpayWebhook(
  params: { rawBody: string; signature: string | null; eventIdHeader: string | null },
  deps: PaymentsDependencies = defaultDeps,
): Promise<{ status: 'processed' | 'duplicate' | 'ignored' }> {
  const webhookSecret = (deps.getWebhookSecret ?? defaultDeps.getWebhookSecret!)();
  if (!webhookSecret) {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Webhook secret is not configured.');
  }
  if (!params.signature) {
    throw new AppError(401, 'UNAUTHORIZED', 'Missing webhook signature.');
  }

  const valid = verifyRazorpayWebhookSignature({
    rawBody: params.rawBody,
    signature: params.signature,
    webhookSecret,
  });
  if (!valid) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid webhook signature.');
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(params.rawBody);
  } catch {
    throw new AppError(400, 'BAD_REQUEST', 'Malformed webhook JSON.');
  }

  const parsed = razorpayWebhookPayloadSchema.safeParse(jsonBody);
  if (!parsed.success) {
    throw new AppError(400, 'BAD_REQUEST', 'Invalid webhook payload.');
  }

  const payloadHash = crypto.createHash('sha256').update(params.rawBody).digest('hex');
  const eventId = params.eventIdHeader?.trim() || `${parsed.data.event}:${payloadHash}`;

  const receipt = await deps.repository.insertWebhookEvent({
    provider: 'razorpay',
    eventId,
    eventType: parsed.data.event,
    payloadHash,
  });
  if (receipt.duplicate) {
    return { status: 'duplicate' };
  }

  try {
    const paymentEntity = parsed.data.payload.payment?.entity;
    if (
      parsed.data.event !== 'payment.captured' ||
      !paymentEntity ||
      paymentEntity.status !== 'captured'
    ) {
      await deps.repository.markWebhookEvent(receipt.id, 'ignored');
      return { status: 'ignored' };
    }

    const result = await deps.repository.recordCapturedPayment({
      providerOrderId: paymentEntity.order_id,
      providerPaymentId: paymentEntity.id,
      amountPaise: paymentEntity.amount,
      currency: paymentEntity.currency,
    });

    if (result.orderStatus === 'confirmed') {
      const enqueue = deps.enqueueNotification ?? enqueueNotificationJob;
      try {
        await enqueue({
          type: 'order.confirmed',
          dedupeKey: `order.confirmed:${result.orderId}`,
          payload: {
            orderId: result.orderId,
            paymentMethod: 'online',
          },
        });
      } catch {
        // Outbox/email outage must never fail webhook payment confirmation (T13).
      }
    }

    await deps.repository.markWebhookEvent(receipt.id, 'processed');
    return { status: 'processed' };
  } catch (error) {
    await deps.repository.markWebhookEvent(
      receipt.id,
      'failed',
      error instanceof Error ? error.message : 'Unknown error',
    );
    throw error;
  }
}
