import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { listPublicProductsMock, getPublicProductBySlugMock } = vi.hoisted(() => ({
  listPublicProductsMock: vi.fn(),
  getPublicProductBySlugMock: vi.fn(),
}));

vi.mock('@/modules/catalogue', async () => {
  const actual = await vi.importActual<typeof import('@/modules/catalogue')>('@/modules/catalogue');
  return {
    ...actual,
    listPublicProducts: listPublicProductsMock,
    getPublicProductBySlug: getPublicProductBySlugMock,
    getCachedPublicProductBySlug: getPublicProductBySlugMock,
  };
});

import { AppError } from '@/lib/api-error';
import { generateMetadata as generateProductMetadata } from './products/[slug]/page';
import robots from './robots';
import sitemap from './sitemap';

describe('E08 SEO & metadata (robots, sitemap, product metadata)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('robots disallows admin, api, checkout, and account paths and links sitemap', () => {
    const res = robots();
    const rule = Array.isArray(res.rules) ? res.rules[0] : res.rules;
    expect(rule?.disallow).toEqual(
      expect.arrayContaining(['/admin', '/api/', '/checkout', '/account']),
    );
    expect(res.sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it('sitemap paginates published products across cursors and degrades gracefully on DB error', async () => {
    listPublicProductsMock
      .mockResolvedValueOnce({
        items: [{ slug: 'canvas-tote' }],
        nextCursor: 'cursor-1',
      })
      .mockResolvedValueOnce({
        items: [{ slug: 'leather-crossbody' }],
        nextCursor: null,
      });

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith('/support'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/policies/shipping'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/products/canvas-tote'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/products/leather-crossbody'))).toBe(true);
    expect(listPublicProductsMock).toHaveBeenCalledTimes(2);

    listPublicProductsMock.mockRejectedValueOnce(new Error('DB down'));
    const fallbackEntries = await sitemap();
    expect(fallbackEntries.some((e) => e.url.endsWith('/policies/shipping'))).toBe(true);
  });

  it('product generateMetadata returns canonical metadata and consistent 404 title', async () => {
    getPublicProductBySlugMock.mockResolvedValueOnce({
      slug: 'canvas-tote',
      title: 'Canvas Tote',
      description: 'Everyday bag.',
    });

    const meta = await generateProductMetadata({
      params: Promise.resolve({ slug: 'canvas-tote' }),
    });
    expect(meta.title).toBe('Canvas Tote');
    expect(meta.alternates?.canonical).toBe('/products/canvas-tote');

    getPublicProductBySlugMock.mockRejectedValueOnce(
      new AppError(404, 'NOT_FOUND', 'Product not found.'),
    );
    const notFoundMeta = await generateProductMetadata({
      params: Promise.resolve({ slug: 'missing-bag' }),
    });
    expect(notFoundMeta.title).toBe('Product Not Found');
  });
});
