import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  getDb: vi.fn(),
}));

import { AppError } from '@/lib/api-error';
import type { IdentityDependencies } from '@/modules/identity/identity.service';
import type { RazorpayClient } from '@/modules/payments/razorpay.client';
import type { FulfilmentRepository } from './fulfilment.repository';
import {
  cancelOwnOrder,
  issueAdminRefund,
  transitionShipmentForAdmin,
  updateCodRemittanceForAdmin,
  type FulfilmentDependencies,
} from './fulfilment.service';
import { cancelOrderSchema } from './fulfilment.types';

function createMemoryFulfilmentDeps(isAdminMfa: boolean = true): {
  deps: FulfilmentDependencies;
  refundCallCount: () => number;
} {
  let shipmentStatus = 'ready';
  let refundedTotal = 0;
  let refundCalls = 0;
  const capturedAmount = 200_000;
  const refundKeys = new Map<string, { id: string; amountPaise: number; status: string }>();

  const identityDeps: IdentityDependencies = {
    getSessionUser: async () => ({
      userId: isAdminMfa ? 'admin-1' : 'cust-1',
      emailVerified: true,
      aal: isAdminMfa ? 'aal2' : 'aal1',
    }),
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
    async fetchPayment(id) {
      return {
        id,
        orderId: 'order_rzp_1',
        amountPaise: 200_000,
        currency: 'INR',
        status: 'captured',
      };
    },
    async createRefund() {
      refundCalls += 1;
      return { providerRefundId: `rfnd_${Date.now()}`, status: 'processed' };
    },
  };

  const repository: FulfilmentRepository = {
    async cancelOrderItems({ orderId }) {
      if (shipmentStatus === 'dispatched') {
        throw new AppError(
          409,
          'CONFLICT',
          'Cannot cancel items from a dispatched or closed shipment.',
        );
      }
      shipmentStatus = 'cancelled';
      return {
        result: {
          orderId,
          orderStatus: 'cancelled',
          refundedAmountPaise: 180_000,
          refundId: 'ref-cancel-1',
          couponDisclosure:
            'Coupon discounts applied to this order cannot be re-claimed or re-used after cancellation.',
        },
        refundSubmission: {
          refundId: 'ref-cancel-1',
          providerPaymentId: 'pay_rzp_1',
          amountPaise: 180_000,
        },
      };
    },
    async transitionShipment({ shipmentId, input }) {
      if (shipmentStatus === 'cancelled' && input.targetStatus === 'dispatched') {
        throw new AppError(
          409,
          'CONFLICT',
          'Cannot transition shipment from cancelled to dispatched.',
        );
      }
      shipmentStatus = input.targetStatus;
      return {
        id: shipmentId,
        mode: 'ready',
        batchId: null,
        feePaise: 10_000,
        status: shipmentStatus,
        courier: input.courier ?? null,
        trackingNumber: input.trackingNumber ?? null,
      };
    },
    async createRefundRequest({ input, idempotencyKey }) {
      const existing = refundKeys.get(idempotencyKey);
      if (existing) {
        return {
          refund: {
            id: existing.id,
            orderId: input.orderId,
            paymentId: 'pay-1',
            amountPaise: existing.amountPaise,
            providerRefundId: 'rfnd_existing',
            status: existing.status,
            reason: input.reason,
          },
          providerPaymentId: 'pay_rzp_1',
          shouldSubmit: false,
        };
      }
      if (refundedTotal + input.amountPaise > capturedAmount) {
        throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Refund exceeds eligible captured amount.');
      }
      refundedTotal += input.amountPaise;
      const id = `ref-${refundKeys.size + 1}`;
      refundKeys.set(idempotencyKey, { id, amountPaise: input.amountPaise, status: 'submitted' });
      return {
        refund: {
          id,
          orderId: input.orderId,
          paymentId: 'pay-1',
          amountPaise: input.amountPaise,
          providerRefundId: null,
          status: 'submitted',
          reason: input.reason,
        },
        providerPaymentId: 'pay_rzp_1',
        shouldSubmit: true,
      };
    },
    async completeRefundSubmission({ refundId, providerRefundId, succeeded }) {
      return {
        id: refundId,
        orderId: 'ord-1',
        paymentId: 'pay-1',
        amountPaise: 100_000,
        providerRefundId,
        status: succeeded ? 'succeeded' : 'failed',
        reason: 'Partial refund',
      };
    },
    async updateCodRemittance({ remittanceId, input }) {
      const expected = 110_000;
      const discrepancy =
        input.collectedAmountPaise !== expected ||
        (input.remittedAmountPaise != null &&
          input.remittedAmountPaise !== input.collectedAmountPaise);
      return {
        id: remittanceId,
        orderId: 'ord-1',
        shipmentId: 'ship-1',
        expectedAmountPaise: expected,
        collectedAmountPaise: input.collectedAmountPaise,
        remittedAmountPaise: input.remittedAmountPaise ?? null,
        status: discrepancy ? 'discrepancy' : 'remitted',
      };
    },
  };

  return {
    deps: { repository, identityDeps, razorpayClient },
    refundCallCount: () => refundCalls,
  };
}

describe('Fulfilment, Cancellation & Refunds T11–T12', () => {
  it('T11 / B02: cancels pre-dispatch order, submits provider refund, discloses coupon rule, and blocks dispatch', async () => {
    const { deps, refundCallCount } = createMemoryFulfilmentDeps(true);
    const cancelRes = await cancelOwnOrder(
      '11111111-1111-4111-8111-111111111111',
      {
        reason: 'Changed mind',
        items: [{ orderItemId: '22222222-2222-4222-8222-222222222222', qty: 1 }],
      },
      'cancel-key-1234',
      deps,
    );
    expect(cancelRes.orderStatus).toBe('cancelled');
    expect(cancelRes.couponDisclosure).toContain('cannot be re-claimed');
    expect(refundCallCount()).toBe(1);

    await expect(
      transitionShipmentForAdmin(
        '33333333-3333-4333-8333-333333333333',
        { targetStatus: 'dispatched', courier: 'BlueDart', trackingNumber: 'BD123' },
        deps,
      ),
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });
  });

  it('T11: rejects duplicate orderItemId entries in cancelOrderSchema', () => {
    const parsed = cancelOrderSchema.safeParse({
      reason: 'Duplicate test',
      items: [
        { orderItemId: '22222222-2222-4222-8222-222222222222', qty: 1 },
        { orderItemId: '22222222-2222-4222-8222-222222222222', qty: 1 },
      ],
    });
    expect(parsed.success).toBe(false);
  });

  it('T11: bounds partial refunds to captured amount and handles repeated idempotent requests', async () => {
    const { deps, refundCallCount } = createMemoryFulfilmentDeps(true);
    const r1 = await issueAdminRefund(
      { orderId: '11111111-1111-4111-8111-111111111111', amountPaise: 100_000, reason: 'Partial' },
      'refund-key-1',
      deps,
    );
    expect(r1.status).toBe('succeeded');
    expect(refundCallCount()).toBe(1);

    const r1Dup = await issueAdminRefund(
      { orderId: '11111111-1111-4111-8111-111111111111', amountPaise: 100_000, reason: 'Partial' },
      'refund-key-1',
      deps,
    );
    expect(r1Dup.id).toBe(r1.id);
    expect(refundCallCount()).toBe(1);

    await expect(
      issueAdminRefund(
        {
          orderId: '11111111-1111-4111-8111-111111111111',
          amountPaise: 150_000,
          reason: 'Too much',
        },
        'refund-key-2',
        deps,
      ),
    ).rejects.toMatchObject({ status: 422, code: 'UNPROCESSABLE_ENTITY' });
  });

  it('T12: flags COD collection/remittance discrepancy cleanly', async () => {
    const { deps } = createMemoryFulfilmentDeps(true);
    const res = await updateCodRemittanceForAdmin(
      '44444444-4444-4444-8444-444444444444',
      { collectedAmountPaise: 100_000, remittedAmountPaise: 100_000 },
      deps,
    );
    expect(res.status).toBe('discrepancy');
  });
});
