import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockAddCartItem } = vi.hoisted(() => ({
  mockAddCartItem: vi.fn(),
}));

vi.mock('@/lib/cart-owner', () => ({
  resolveCartOwner: async () => ({ owner: { kind: 'guest', guestToken: 'guest-1' } }),
  attachGuestCartCookie: vi.fn(),
}));

vi.mock('@/modules/cart', async () => {
  const actual = await vi.importActual<typeof import('@/modules/cart')>('@/modules/cart');
  return {
    ...actual,
    addCartItem: mockAddCartItem,
  };
});

import { POST } from './route';

describe('POST /api/v1/cart/items', () => {
  it('rejects cross-origin requests with 403 FORBIDDEN', async () => {
    const req = new Request('http://localhost:3000/api/v1/cart/items', {
      method: 'POST',
      headers: { origin: 'https://evil.example.com', 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('rejects preorder mode without batchId with 400 BAD_REQUEST', async () => {
    const req = new Request('http://localhost:3000/api/v1/cart/items', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({
        variantId: '11111111-1111-4111-8111-111111111111',
        qty: 1,
        mode: 'preorder',
      }),
    });
    const response = await POST(req);
    expect(response.status).toBe(400);
  });
});
