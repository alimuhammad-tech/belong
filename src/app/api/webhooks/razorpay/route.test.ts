import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockProcessRazorpayWebhook } = vi.hoisted(() => ({
  mockProcessRazorpayWebhook: vi.fn(),
}));

vi.mock('@/modules/payments', async () => {
  const actual = await vi.importActual<typeof import('@/modules/payments')>('@/modules/payments');
  return {
    ...actual,
    processRazorpayWebhook: mockProcessRazorpayWebhook,
  };
});

import { AppError } from '@/lib/api-error';
import { POST } from './route';

describe('POST /api/webhooks/razorpay', () => {
  it('returns 401 when signature is invalid', async () => {
    mockProcessRazorpayWebhook.mockRejectedValueOnce(
      new AppError(401, 'UNAUTHORIZED', 'Invalid webhook signature.'),
    );
    const req = new Request('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      headers: { 'x-razorpay-signature': 'bad' },
      body: '{}',
    });
    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('acknowledges durable receipt with 200', async () => {
    mockProcessRazorpayWebhook.mockResolvedValueOnce({ status: 'processed' });
    const req = new Request('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      headers: { 'x-razorpay-signature': 'valid', 'x-razorpay-event-id': 'evt_1' },
      body: '{}',
    });
    const response = await POST(req);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'processed' });
  });
});
