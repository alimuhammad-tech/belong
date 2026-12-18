import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { submitVerifiedReviewMock } = vi.hoisted(() => ({
  submitVerifiedReviewMock: vi.fn(),
}));

vi.mock('@/modules/marketing', async () => {
  const actual = await vi.importActual<typeof import('@/modules/marketing')>('@/modules/marketing');
  return {
    ...actual,
    submitVerifiedReview: submitVerifiedReviewMock,
  };
});

import { POST } from './route';

describe('POST /api/v1/reviews', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates rating bounds and creates pending verified review on same-origin POST', async () => {
    const badReq = new Request('http://localhost:3000/api/v1/reviews', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      body: JSON.stringify({
        orderItemId: '11111111-1111-4111-8111-111111111111',
        rating: 6,
        body: 'Too high',
      }),
    });
    const badRes = await POST(badReq);
    expect(badRes.status).toBe(400);

    submitVerifiedReviewMock.mockResolvedValue({
      id: 'rev-1',
      status: 'pending',
      rating: 5,
    });

    const okReq = new Request('http://localhost:3000/api/v1/reviews', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      body: JSON.stringify({
        orderItemId: '11111111-1111-4111-8111-111111111111',
        rating: 5,
        body: 'Love the leather finish.',
      }),
    });
    const okRes = await POST(okReq);
    expect(okRes.status).toBe(201);
    const body = await okRes.json();
    expect(body.review.status).toBe('pending');
  });
});
