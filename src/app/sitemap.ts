import type { MetadataRoute } from 'next';
import { getServerEnv } from '@/lib/env';
import { listPublicProducts } from '@/modules/catalogue';

export const revalidate = 3600;

const STATIC_LAST_MODIFIED = new Date('2026-12-18T00:00:00.000Z');
const MAX_SITEMAP_PRODUCTS = 49_000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { APP_URL } = getServerEnv();
  const baseUrl = APP_URL.replace(/\/+$/, '');

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: STATIC_LAST_MODIFIED,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/products`,
      lastModified: STATIC_LAST_MODIFIED,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: STATIC_LAST_MODIFIED,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/support`,
      lastModified: STATIC_LAST_MODIFIED,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/policies/shipping`,
      lastModified: STATIC_LAST_MODIFIED,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/policies/returns`,
      lastModified: STATIC_LAST_MODIFIED,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/policies/privacy`,
      lastModified: STATIC_LAST_MODIFIED,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/policies/terms`,
      lastModified: STATIC_LAST_MODIFIED,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
  ];

  try {
    const productRoutes: MetadataRoute.Sitemap = [];
    let cursor: string | undefined;

    do {
      const productPage = await listPublicProducts({ limit: 50, cursor });
      for (const product of productPage.items) {
        productRoutes.push({
          url: `${baseUrl}/products/${product.slug}`,
          lastModified: STATIC_LAST_MODIFIED,
          changeFrequency: 'weekly',
          priority: 0.8,
        });
        if (productRoutes.length >= MAX_SITEMAP_PRODUCTS) {
          break;
        }
      }
      cursor = productPage.nextCursor ?? undefined;
    } while (cursor && productRoutes.length < MAX_SITEMAP_PRODUCTS);

    return [...staticRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}
