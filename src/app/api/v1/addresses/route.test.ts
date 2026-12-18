import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockListOwnAddresses, mockCreateOwnAddress } = vi.hoisted(() => ({
  mockListOwnAddresses: vi.fn(),
  mockCreateOwnAddress: vi.fn(),
}));

vi.mock('@/modules/identity', async () => {
  const actual = await vi.importActual<typeof import('@/modules/identity')>('@/modules/identity');
  return {
    ...actual,
    listOwnAddresses: mockListOwnAddresses,
    createOwnAddress: mockCreateOwnAddress,
  };
});

import { AppError } from '@/lib/api-error';
import { GET, POST } from './route';

describe('/api/v1/addresses route handlers', () => {
  it('GET returns 401 envelope when unauthenticated', async () => {
    mockListOwnAddresses.mockRejectedValueOnce(
      new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'),
    );

    const response = await GET();
    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = (await response.json()) as { error: { code: string; requestId: string } };
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(typeof body.error.requestId).toBe('string');
  });

  it('POST rejects cross-origin requests with 403 FORBIDDEN', async () => {
    const req = new Request('http://localhost:3000/api/v1/addresses', {
      method: 'POST',
      headers: { origin: 'https://attacker.example.com', 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });

    const response = await POST(req);
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('POST rejects invalid PIN code with 400 BAD_REQUEST and fieldErrors', async () => {
    const req = new Request('http://localhost:3000/api/v1/addresses', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({
        recipientName: 'Asha',
        line1: '12 MG Road',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '123',
      }),
    });

    const response = await POST(req);
    expect(response.status).toBe(400);
    const body = (await response.json()) as {
      error: { code: string; fieldErrors?: Record<string, string[]> };
    };
    expect(body.error.code).toBe('BAD_REQUEST');
    expect(body.error.fieldErrors?.postalCode).toBeDefined();
  });
});
