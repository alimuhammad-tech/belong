import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { listOrdersForAdminMock } = vi.hoisted(() => ({
  listOrdersForAdminMock: vi.fn(),
}));

vi.mock('@/modules/admin', () => ({
  listOrdersForAdmin: listOrdersForAdminMock,
}));

import { GET } from './route';

describe('GET /api/v1/admin/orders', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects invalid status filter and returns paginated admin orders', async () => {
    const badReq = new Request('http://admin.localhost:3000/api/v1/admin/orders?status=invalid');
    expect((await GET(badReq)).status).toBe(400);

    listOrdersForAdminMock.mockResolvedValue({
      items: [{ id: 'ord-1', orderNumber: 'BLG-1', status: 'confirmed' }],
      nextCursor: null,
    });

    const okReq = new Request(
      'http://admin.localhost:3000/api/v1/admin/orders?status=confirmed&limit=10',
    );
    const res = await GET(okReq);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.orders).toHaveLength(1);
    expect(listOrdersForAdminMock).toHaveBeenCalledWith({
      status: 'confirmed',
      cursor: undefined,
      limit: 10,
    });
  });
});
