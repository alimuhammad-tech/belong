import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { listOwnWishlistMock, addOwnWishlistItemMock } = vi.hoisted(() => ({
  listOwnWishlistMock: vi.fn(),
  addOwnWishlistItemMock: vi.fn(),
}));

vi.mock('@/modules/marketing', async () => {
  const actual = await vi.importActual<typeof import('@/modules/marketing')>('@/modules/marketing');
  return {
    ...actual,
    listOwnWishlist: listOwnWishlistMock,
    addOwnWishlistItem: addOwnWishlistItemMock,
  };
});

import { GET, POST } from './route';

describe('GET/POST /api/v1/wishlist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists own wishlist items', async () => {
    listOwnWishlistMock.mockResolvedValue({
      items: [{ id: 'wish-1', variantId: 'var-1' }],
      nextCursor: null,
    });

    const res = await GET(new Request('http://localhost:3000/api/v1/wishlist'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(1);
  });

  it('rejects cross-origin POST and creates wishlist item on same-origin POST', async () => {
    const crossOrigin = new Request('http://localhost:3000/api/v1/wishlist', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
      },
      body: JSON.stringify({ variantId: '11111111-1111-4111-8111-111111111111' }),
    });
    const crossRes = await POST(crossOrigin);
    expect(crossRes.status).toBe(403);

    addOwnWishlistItemMock.mockResolvedValue({
      id: 'wish-1',
      variantId: '11111111-1111-4111-8111-111111111111',
    });

    const sameOrigin = new Request('http://localhost:3000/api/v1/wishlist', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      body: JSON.stringify({ variantId: '11111111-1111-4111-8111-111111111111' }),
    });
    const okRes = await POST(sameOrigin);
    expect(okRes.status).toBe(201);
    const okBody = await okRes.json();
    expect(okBody.item.id).toBe('wish-1');
  });
});
