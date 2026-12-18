import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockCreatePreorderBatchForAdmin } = vi.hoisted(() => ({
  mockCreatePreorderBatchForAdmin: vi.fn(),
}));

vi.mock('@/modules/inventory', async () => {
  const actual = await vi.importActual<typeof import('@/modules/inventory')>('@/modules/inventory');
  return {
    ...actual,
    createPreorderBatchForAdmin: mockCreatePreorderBatchForAdmin,
  };
});

import { AppError } from '@/lib/api-error';
import { POST } from './route';

describe('POST /api/v1/admin/preorder-batches', () => {
  it('rejects non-admin origin with 403 FORBIDDEN', async () => {
    const req = new Request('http://admin.localhost:3000/api/v1/admin/preorder-batches', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('rejects past dispatchDate with 400 BAD_REQUEST', async () => {
    const req = new Request('http://admin.localhost:3000/api/v1/admin/preorder-batches', {
      method: 'POST',
      headers: { origin: 'http://admin.localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({
        variantId: '11111111-1111-4111-8111-111111111111',
        capacity: 10,
        dispatchDate: '2020-01-01T00:00:00.000Z',
      }),
    });
    const response = await POST(req);
    expect(response.status).toBe(400);
  });

  it('returns 403 MFA_REQUIRED when admin lacks aal2', async () => {
    mockCreatePreorderBatchForAdmin.mockRejectedValueOnce(
      new AppError(403, 'MFA_REQUIRED', 'Multi-factor authentication is required.'),
    );
    const req = new Request('http://admin.localhost:3000/api/v1/admin/preorder-batches', {
      method: 'POST',
      headers: { origin: 'http://admin.localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({
        variantId: '11111111-1111-4111-8111-111111111111',
        capacity: 10,
        dispatchDate: '2028-01-01T00:00:00.000Z',
      }),
    });
    const response = await POST(req);
    expect(response.status).toBe(403);
  });
});
