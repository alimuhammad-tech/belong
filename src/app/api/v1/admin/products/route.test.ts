import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockCreateAdminProduct, mockListAdminProducts } = vi.hoisted(() => ({
  mockCreateAdminProduct: vi.fn(),
  mockListAdminProducts: vi.fn(),
}));

vi.mock('@/modules/catalogue', async () => {
  const actual = await vi.importActual<typeof import('@/modules/catalogue')>('@/modules/catalogue');
  return {
    ...actual,
    createAdminProduct: mockCreateAdminProduct,
    listAdminProducts: mockListAdminProducts,
  };
});

import { AppError } from '@/lib/api-error';
import { GET, POST } from './route';

describe('/api/v1/admin/products', () => {
  it('GET enforces MFA and returns 403 MFA_REQUIRED when missing', async () => {
    mockListAdminProducts.mockRejectedValueOnce(
      new AppError(403, 'MFA_REQUIRED', 'Multi-factor authentication is required.'),
    );
    const req = new Request('http://admin.localhost:3000/api/v1/admin/products');
    const response = await GET(req);
    expect(response.status).toBe(403);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('POST rejects storefront origin with 403 FORBIDDEN', async () => {
    const req = new Request('http://admin.localhost:3000/api/v1/admin/products', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('POST rejects invalid product payload from admin origin with 400 BAD_REQUEST', async () => {
    const req = new Request('http://admin.localhost:3000/api/v1/admin/products', {
      method: 'POST',
      headers: { origin: 'http://admin.localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({ slug: 'INVALID SLUG', title: '', variants: [] }),
    });
    const response = await POST(req);
    expect(response.status).toBe(400);
  });
});
