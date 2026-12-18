import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockCreateCheckoutOrder } = vi.hoisted(() => ({
  mockCreateCheckoutOrder: vi.fn(),
}));

vi.mock('@/modules/orders', async () => {
  const actual = await vi.importActual<typeof import('@/modules/orders')>('@/modules/orders');
  return {
    ...actual,
    createCheckoutOrder: mockCreateCheckoutOrder,
  };
});

import { AppError } from '@/lib/api-error';
import { POST } from './route';

describe('POST /api/v1/checkout/orders', () => {
  it('requires Idempotency-Key header', async () => {
    const req = new Request('http://localhost:3000/api/v1/checkout/orders', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({
        quoteId: '11111111-1111-4111-8111-111111111111',
        paymentMethod: 'online',
      }),
    });
    const response = await POST(req);
    expect(response.status).toBe(400);
  });

  it('rejects COD on preorder/mixed carts with 422 UNPROCESSABLE_ENTITY (B01 / S07)', async () => {
    mockCreateCheckoutOrder.mockRejectedValueOnce(
      new AppError(
        422,
        'UNPROCESSABLE_ENTITY',
        'Cash on Delivery is not available for pre-order or mixed carts.',
      ),
    );
    const req = new Request('http://localhost:3000/api/v1/checkout/orders', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
        'idempotency-key': 'idem-key-12345678',
      },
      body: JSON.stringify({
        quoteId: '11111111-1111-4111-8111-111111111111',
        paymentMethod: 'cod',
      }),
    });
    const response = await POST(req);
    expect(response.status).toBe(422);
  });
});
