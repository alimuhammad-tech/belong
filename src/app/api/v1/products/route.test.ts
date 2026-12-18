import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockListPublicProducts } = vi.hoisted(() => ({
  mockListPublicProducts: vi.fn(),
}));

vi.mock('@/modules/catalogue', async () => {
  const actual = await vi.importActual<typeof import('@/modules/catalogue')>('@/modules/catalogue');
  return {
    ...actual,
    listPublicProducts: mockListPublicProducts,
  };
});

import { GET } from './route';

describe('GET /api/v1/products', () => {
  it('returns 400 BAD_REQUEST for invalid cursor', async () => {
    const req = new Request('http://localhost:3000/api/v1/products?cursor=invalid');
    const response = await GET(req);
    expect(response.status).toBe(400);
  });

  it('returns paginated published products with cache headers', async () => {
    mockListPublicProducts.mockResolvedValueOnce({ items: [], nextCursor: null });
    const req = new Request('http://localhost:3000/api/v1/products?collection=entry&limit=10');
    const response = await GET(req);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toContain('s-maxage=60');
    const body = (await response.json()) as { products: unknown[]; nextCursor: string | null };
    expect(body).toEqual({ products: [], nextCursor: null });
  });
});
