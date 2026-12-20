import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProductDetailClient } from '@/components/ProductDetailClient';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { AppError } from '@/lib/api-error';
import { getServerEnv } from '@/lib/env';
import {
  formatInrFromPaise,
  getPublicProductBySlug,
  listPublicCollections,
  listPublicProducts,
} from '@/modules/catalogue';
import { slugSchema } from '@/modules/catalogue/catalogue.types';
import { listApprovedProductReviews } from '@/modules/marketing';

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) {
    return { title: 'Product Not Found' };
  }
  try {
    const product = await getPublicProductBySlug(parsed.data);
    return {
      title: product.title,
      description: product.description ?? `${product.title} from BELONG.`,
      alternates: { canonical: `/products/${product.slug}` },
      openGraph: {
        title: product.title,
        description: product.description ?? `${product.title} from BELONG.`,
        url: `/products/${product.slug}`,
      },
    };
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      return { title: 'Product Not Found' };
    }
    return { title: 'Product' };
  }
}

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) {
    notFound();
  }

  let product;
  try {
    product = await getPublicProductBySlug(parsed.data);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const [collections, reviewsPage, relatedPage] = await Promise.all([
    listPublicCollections().catch(() => []),
    listApprovedProductReviews({ productId: product.id, limit: 10 }).catch(() => ({
      items: [],
      nextCursor: null,
    })),
    listPublicProducts({ collection: product.collections[0]?.slug, limit: 4 }).catch(() => ({
      items: [],
      nextCursor: null,
    })),
  ]);

  const relatedProducts = relatedPage.items.filter((p) => p.id !== product.id).slice(0, 3);

  const baseUrl = getServerEnv().APP_URL.replace(/\/+$/, '');
  const productUrl = `${baseUrl}/products/${product.slug}`;
  const offers = product.variants.map((variant) => ({
    '@type': 'Offer',
    sku: variant.sku,
    url: productUrl,
    priceCurrency: 'INR',
    price: (variant.pricePaise / 100).toFixed(2),
  }));
  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    url: productUrl,
    description: product.description ?? `${product.title} from BELONG.`,
    sku: product.variants[0]?.sku,
    offers: offers.length === 1 ? offers[0] : offers.length > 1 ? offers : undefined,
  };

  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader collections={collections} />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Link
          href="/products"
          className="text-xs uppercase tracking-[0.18em] text-[#57524b] hover:text-[#111111]"
        >
          ← Back to Catalogue
        </Link>

        <ProductDetailClient product={product} reviews={reviewsPage.items} />

        {relatedProducts.length > 0 ? (
          <section
            className="mt-16 border-t border-[#111111]/15 pt-10"
            aria-labelledby="related-heading"
          >
            <h2 id="related-heading" className="text-lg font-medium uppercase tracking-[0.14em]">
              Related Silhouettes
            </h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-3">
              {relatedProducts.map((rel) => (
                <Link
                  key={rel.id}
                  href={`/products/${rel.slug}`}
                  className="border border-[#111111]/15 bg-[#ebe3d5]/60 transition hover:border-[#111111]/55"
                >
                  <div className="flex aspect-[4/5] items-center justify-center border-b border-[#111111]/10 bg-[#e6ddd0] p-4 text-center text-xs uppercase tracking-[0.16em] text-[#57524b]">
                    {rel.media[0]?.altText ?? 'Product Image'}
                  </div>
                  <div className="p-4">
                    <p className="text-sm font-medium uppercase tracking-wide">{rel.title}</p>
                    {rel.variants[0] ? (
                      <p className="mt-1 text-xs text-[#57524b]">
                        {formatInrFromPaise(rel.variants[0].pricePaise)}
                      </p>
                    ) : null}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(productJsonLd).replace(/</g, '\\u003c'),
          }}
        />
      </main>
      <StorefrontFooter />
    </div>
  );
}
