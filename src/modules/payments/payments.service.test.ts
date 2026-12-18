import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  getDb: vi.fn(),
}));

import type { IdentityDependencies } from '@/modules/identity/identity.service';
import type { PaymentsRepository } from './payments.repository';
import {
  processRazorpayWebhook,
  verifyClientPayment,
  type PaymentsDependencies,
} from './payments.service';
import type { RazorpayClient } from './razorpay.client';

const TEST_SECRET = 'rzp_test_secret_placeholder_123';
const TEST_WEBHOOK_SECRET = 'rzp_webhook_secret_placeholder_456';

function signPayment(orderId: string, paymentId: string): string {
  return crypto.createHmac('sha256', TEST_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
}

function signWebhook(rawBody: string): string {
  return crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(rawBody, 'utf8').digest('hex');
}

function createMemoryPaymentsDeps(
  options: {
    amountPaise?: number;
    currency?: string;
    providerStatus?: string;
    simulateLateExpiredStockExhausted?: boolean;
  } = {},
): {
  deps: PaymentsDependencies;
  capturedCount: () => number;
} {
  const capturedIds = new Set<string>();
  const webhookEvents = new Map<string, 'received' | 'processed' | 'ignored' | 'failed'>();

  const identityDeps: IdentityDependencies = {
    getSessionUser: async () => ({ userId: 'user-1', emailVerified: true, aal: 'aal1' }),
    repository: {
      async findOrCreateCustomerProfile(userId) {
        return { id: userId, role: 'customer' };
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
      async createAuditLog() {},
      async listRecentAuditLogs() {
        return { items: [], nextCursor: null };
      },
    },
  };

  const razorpayClient: RazorpayClient = {
    async createOrder() {
      return { providerOrderId: 'order_rzp_1' };
    },
    async fetchPayment(paymentId) {
      return {
        id: paymentId,
        orderId: 'order_rzp_1',
        amountPaise: options.amountPaise ?? 250_000,
        currency: options.currency ?? 'INR',
        status: options.providerStatus ?? 'captured',
      };
    },
    async createRefund() {
      return { providerRefundId: 'rfnd_test', status: 'processed' };
    },
  };

  const repository: PaymentsRepository = {
    async findOwnedAttempt(userId, orderId) {
      if (userId !== 'user-1' || orderId !== '11111111-1111-4111-8111-111111111111') {
        return null;
      }
      return {
        attemptId: 'att-1',
        amountPaise: 250_000,
        currency: 'INR',
      };
    },
    async recordCapturedPayment({ providerPaymentId, amountPaise, currency }) {
      if (currency !== 'INR') {
        throw new Error('Invalid payment currency.');
      }
      if (amountPaise !== 250_000) {
        throw new Error('Captured amount mismatch.');
      }
      if (capturedIds.has(providerPaymentId)) {
        return {
          orderId: '11111111-1111-4111-8111-111111111111',
          orderStatus: 'confirmed',
          paymentStatus: 'already_captured',
        };
      }
      capturedIds.add(providerPaymentId);
      if (options.simulateLateExpiredStockExhausted) {
        return {
          orderId: '11111111-1111-4111-8111-111111111111',
          orderStatus: 'exception',
          paymentStatus: 'exception',
        };
      }
      return {
        orderId: '11111111-1111-4111-8111-111111111111',
        orderStatus: 'confirmed',
        paymentStatus: 'captured',
      };
    },
    async insertWebhookEvent({ provider, eventId }) {
      const key = `${provider}:${eventId}`;
      const state = webhookEvents.get(key);
      if (state === 'processed' || state === 'ignored') {
        return { id: '', duplicate: true };
      }
      webhookEvents.set(key, 'received');
      return { id: key, duplicate: false };
    },
    async markWebhookEvent(id, state) {
      webhookEvents.set(id, state);
    },
  };

  return {
    deps: {
      repository,
      identityDeps,
      razorpayClient,
      getKeySecret: () => TEST_SECRET,
      getWebhookSecret: () => TEST_WEBHOOK_SECRET,
    },
    capturedCount: () => capturedIds.size,
  };
}

describe('Payments T08–T10: signature verification, provider check, idempotency, and late capture', () => {
  it('T08: rejects invalid payment signature, uncaptured provider status, and invalid webhook signature', async () => {
    const { deps } = createMemoryPaymentsDeps();

    await expect(
      verifyClientPayment(
        {
          orderId: '11111111-1111-4111-8111-111111111111',
          razorpayOrderId: 'order_rzp_1',
          razorpayPaymentId: 'pay_rzp_1',
          razorpaySignature: '00000000000000000000000000000000',
        },
        deps,
      ),
    ).rejects.toMatchObject({ status: 422, code: 'UNPROCESSABLE_ENTITY' });

    const uncaptured = createMemoryPaymentsDeps({ providerStatus: 'authorized' });
    await expect(
      verifyClientPayment(
        {
          orderId: '11111111-1111-4111-8111-111111111111',
          razorpayOrderId: 'order_rzp_1',
          razorpayPaymentId: 'pay_rzp_auth',
          razorpaySignature: signPayment('order_rzp_1', 'pay_rzp_auth'),
        },
        uncaptured.deps,
      ),
    ).rejects.toMatchObject({ status: 422, code: 'UNPROCESSABLE_ENTITY' });

    await expect(
      processRazorpayWebhook(
        {
          rawBody: JSON.stringify({ event: 'payment.captured', payload: {} }),
          signature: 'invalid_sig',
          eventIdHeader: 'evt_1',
        },
        deps,
      ),
    ).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
  });

  it('T08: rejects wrong amount or non-INR currency in webhook', async () => {
    const { deps } = createMemoryPaymentsDeps({ amountPaise: 250_000 });
    const badCurrencyBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_1',
            order_id: 'order_rzp_1',
            amount: 250_000,
            currency: 'USD',
            status: 'captured',
          },
        },
      },
    });
    await expect(
      processRazorpayWebhook(
        {
          rawBody: badCurrencyBody,
          signature: signWebhook(badCurrencyBody),
          eventIdHeader: 'evt_usd',
        },
        deps,
      ),
    ).rejects.toThrow(/currency/i);

    const badAmountBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_2',
            order_id: 'order_rzp_1',
            amount: 100,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    await expect(
      processRazorpayWebhook(
        {
          rawBody: badAmountBody,
          signature: signWebhook(badAmountBody),
          eventIdHeader: 'evt_amt',
        },
        deps,
      ),
    ).rejects.toThrow(/amount/i);
  });

  it('T09: duplicate webhook and client verify cause exactly one captured payment effect', async () => {
    const { deps, capturedCount } = createMemoryPaymentsDeps();
    const sig = signPayment('order_rzp_1', 'pay_rzp_dup');

    const first = await verifyClientPayment(
      {
        orderId: '11111111-1111-4111-8111-111111111111',
        razorpayOrderId: 'order_rzp_1',
        razorpayPaymentId: 'pay_rzp_dup',
        razorpaySignature: sig,
      },
      deps,
    );
    expect(first.paymentStatus).toBe('captured');

    const second = await verifyClientPayment(
      {
        orderId: '11111111-1111-4111-8111-111111111111',
        razorpayOrderId: 'order_rzp_1',
        razorpayPaymentId: 'pay_rzp_dup',
        razorpaySignature: sig,
      },
      deps,
    );
    expect(second.paymentStatus).toBe('already_captured');
    expect(capturedCount()).toBe(1);

    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_dup',
            order_id: 'order_rzp_1',
            amount: 250_000,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const wh1 = await processRazorpayWebhook(
      { rawBody: webhookBody, signature: signWebhook(webhookBody), eventIdHeader: 'evt_dup' },
      deps,
    );
    const wh2 = await processRazorpayWebhook(
      { rawBody: webhookBody, signature: signWebhook(webhookBody), eventIdHeader: 'evt_dup' },
      deps,
    );
    expect(wh1.status).toBe('processed');
    expect(wh2.status).toBe('duplicate');
    expect(capturedCount()).toBe(1);
  });

  it('T10: flags order as exception when late capture occurs after reservation expiry and stock exhausted', async () => {
    const { deps } = createMemoryPaymentsDeps({ simulateLateExpiredStockExhausted: true });
    const sig = signPayment('order_rzp_1', 'pay_rzp_late');

    const res = await verifyClientPayment(
      {
        orderId: '11111111-1111-4111-8111-111111111111',
        razorpayOrderId: 'order_rzp_1',
        razorpayPaymentId: 'pay_rzp_late',
        razorpaySignature: sig,
      },
      deps,
    );
    expect(res.orderStatus).toBe('exception');
    expect(res.paymentStatus).toBe('exception');
  });
});
