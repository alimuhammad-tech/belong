import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockUpdateCartItemQty, mockDeleteCartItem } = vi.hoisted(() => ({
  mockUpdateCartItemQty: vi.fn(),
  mockDeleteCartItem: vi.fn(),
}));

vi.mock('@/lib/cart-owner', () => ({
  resolveCartOwner: async () => ({ owner: { kind: 'guest', guestToken: 'guest-1' } }),
}));

vi.mock('@/modules/cart', async () => {
  const actual = await vi.importActual<typeof import('@/modules/cart')>('@/modules/cart');
  return {
    ...actual,
    updateCartItemQty: mockUpdateCartItemQty,
    deleteCartItem: mockDeleteCartItem,
  };
});

import { AppError } from '@/lib/api-error';
import { DELETE, PATCH } from './route';

describe('/api/v1/cart/items/[id]', () => {
  it('PATCH rejects cross-origin requests with 403 FORBIDDEN', async () => {
    const req = new Request(
      'http://localhost:3000/api/v1/cart/items/11111111-1111-4111-8111-111111111111',
      {
        method: 'PATCH',
        headers: { origin: 'https://evil.example.com', 'content-type': 'application/json' },
        body: JSON.stringify({ qty: 2 }),
      },
    );
    const response = await PATCH(req, {
      params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }),
    });
    expect(response.status).toBe(403);
  });

  it('DELETE returns 404 when item is not owned by caller', async () => {
    mockDeleteCartItem.mockRejectedValueOnce(
      new AppError(404, 'NOT_FOUND', 'Cart item not found.'),
    );
    const req = new Request(
      'http://localhost:3000/api/v1/cart/items/11111111-1111-4111-8111-111111111111',
      {
        method: 'DELETE',
        headers: { origin: 'http://localhost:3000' },
      },
    );
    const response = await DELETE(req, {
      params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }),
    });
    expect(response.status).toBe(404);
  });
});
