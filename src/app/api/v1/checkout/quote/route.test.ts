import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockCreateCheckoutQuote } = vi.hoisted(() => ({
  mockCreateCheckoutQuote: vi.fn(),
}));

vi.mock('@/lib/cart-owner', () => ({
  resolveCartOwner: async () => ({ owner: { kind: 'user', userId: 'user-1' } }),
  clearGuestCartCookie: vi.fn(),
}));

vi.mock('@/modules/checkout', async () => {
  const actual = await vi.importActual<typeof import('@/modules/checkout')>('@/modules/checkout');
  return {
    ...actual,
    createCheckoutQuote: mockCreateCheckoutQuote,
  };
});

import { AppError } from '@/lib/api-error';
import { POST } from './route';

describe('POST /api/v1/checkout/quote', () => {
  it('rejects cross-origin requests with 403 FORBIDDEN', async () => {
    const req = new Request('http://localhost:3000/api/v1/checkout/quote', {
      method: 'POST',
      headers: { origin: 'https://evil.example.com', 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('rejects unverified user with 403 EMAIL_UNVERIFIED', async () => {
    mockCreateCheckoutQuote.mockRejectedValueOnce(
      new AppError(403, 'EMAIL_UNVERIFIED', 'Email verification is required.'),
    );
    const req = new Request('http://localhost:3000/api/v1/checkout/quote', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({ addressId: '11111111-1111-4111-8111-111111111111' }),
    });
    const response = await POST(req);
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('EMAIL_UNVERIFIED');
  });
});
