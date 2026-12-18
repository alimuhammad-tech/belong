import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { removeOwnWishlistItemMock } = vi.hoisted(() => ({
  removeOwnWishlistItemMock: vi.fn(),
}));

vi.mock('@/modules/marketing', async () => {
  const actual = await vi.importActual<typeof import('@/modules/marketing')>('@/modules/marketing');
  return {
    ...actual,
    removeOwnWishlistItem: removeOwnWishlistItemMock,
  };
});

import { DELETE } from './route';

describe('DELETE /api/v1/wishlist/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects cross-origin DELETE, invalid UUID, and deletes owned wishlist item', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const crossOrigin = new Request(`http://localhost:3000/api/v1/wishlist/${id}`, {
      method: 'DELETE',
      headers: { origin: 'https://evil.example' },
    });
    expect((await DELETE(crossOrigin, { params: Promise.resolve({ id }) })).status).toBe(403);

    const badIdReq = new Request('http://localhost:3000/api/v1/wishlist/not-a-uuid', {
      method: 'DELETE',
      headers: { origin: 'http://localhost:3000' },
    });
    expect((await DELETE(badIdReq, { params: Promise.resolve({ id: 'not-a-uuid' }) })).status).toBe(
      400,
    );

    removeOwnWishlistItemMock.mockResolvedValue(undefined);
    const okReq = new Request(`http://localhost:3000/api/v1/wishlist/${id}`, {
      method: 'DELETE',
      headers: { origin: 'http://localhost:3000' },
    });
    const res = await DELETE(okReq, { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect(removeOwnWishlistItemMock).toHaveBeenCalledWith(id);
  });
});
