import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { moderateReviewForAdminMock } = vi.hoisted(() => ({
  moderateReviewForAdminMock: vi.fn(),
}));

vi.mock('@/modules/marketing', async () => {
  const actual = await vi.importActual<typeof import('@/modules/marketing')>('@/modules/marketing');
  return {
    ...actual,
    moderateReviewForAdmin: moderateReviewForAdminMock,
  };
});

import { PATCH } from './route';

describe('PATCH /api/v1/admin/reviews/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces admin origin and moderates review status', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const crossOrigin = new Request(`http://admin.localhost:3000/api/v1/admin/reviews/${id}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
      },
      body: JSON.stringify({ status: 'approved' }),
    });
    expect((await PATCH(crossOrigin, { params: Promise.resolve({ id }) })).status).toBe(403);

    moderateReviewForAdminMock.mockResolvedValue({
      id,
      status: 'approved',
    });

    const sameAdmin = new Request(`http://admin.localhost:3000/api/v1/admin/reviews/${id}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: 'http://admin.localhost:3000',
      },
      body: JSON.stringify({ status: 'approved' }),
    });
    const res = await PATCH(sameAdmin, { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect(moderateReviewForAdminMock).toHaveBeenCalledWith(id, 'approved');
  });
});
