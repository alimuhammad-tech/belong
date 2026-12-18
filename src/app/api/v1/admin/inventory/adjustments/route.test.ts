import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockAdjustInventoryForAdmin } = vi.hoisted(() => ({
  mockAdjustInventoryForAdmin: vi.fn(),
}));

vi.mock('@/modules/inventory', async () => {
  const actual = await vi.importActual<typeof import('@/modules/inventory')>('@/modules/inventory');
  return {
    ...actual,
    adjustInventoryForAdmin: mockAdjustInventoryForAdmin,
  };
});

import { AppError } from '@/lib/api-error';
import { POST } from './route';

describe('POST /api/v1/admin/inventory/adjustments', () => {
  it('rejects non-admin origin with 403 FORBIDDEN', async () => {
    const req = new Request('http://admin.localhost:3000/api/v1/admin/inventory/adjustments', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('rejects zero delta with 400 BAD_REQUEST', async () => {
    const req = new Request('http://admin.localhost:3000/api/v1/admin/inventory/adjustments', {
      method: 'POST',
      headers: { origin: 'http://admin.localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({
        variantId: '11111111-1111-4111-8111-111111111111',
        delta: 0,
        reason: 'Count correction',
        key: 'adj-key-1',
      }),
    });
    const response = await POST(req);
    expect(response.status).toBe(400);
  });

  it('returns 403 MFA_REQUIRED when admin lacks aal2', async () => {
    mockAdjustInventoryForAdmin.mockRejectedValueOnce(
      new AppError(403, 'MFA_REQUIRED', 'Multi-factor authentication is required.'),
    );
    const req = new Request('http://admin.localhost:3000/api/v1/admin/inventory/adjustments', {
      method: 'POST',
      headers: { origin: 'http://admin.localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({
        variantId: '11111111-1111-4111-8111-111111111111',
        delta: 5,
        reason: 'Restock',
        key: 'adj-key-2',
      }),
    });
    const response = await POST(req);
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('MFA_REQUIRED');
  });
});
