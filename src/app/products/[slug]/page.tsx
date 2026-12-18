import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { AppError } from '@/lib/api-error';
import { getServerEnv } from '@/lib/env';
import {
  formatInrFromPaise,
  getPublicProductBySlug,
  listPublicCollections,
} from '@/modules/catalogue';
import { slugSchema } from '@/modules/catalogue/catalogue.types';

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

  const collections = await listPublicCollections().catch(() => []);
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
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader collections={collections} />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Link
          href="/products"
          className="text-xs uppercase tracking-[0.18em] text-[#f5f0e6]/65 hover:text-[#f5f0e6]"
        >
          ← Back to Catalogue
        </Link>

        <div className="mt-6 grid gap-10 lg:grid-cols-2">
          <div className="space-y-4">
            {product.media.length > 0 ? (
              product.media.map((item) => (
                <div
                  key={item.id}
                  className="flex aspect-[4/5] w-full flex-col items-center justify-center border border-[#f5f0e6]/15 bg-[#181614] p-8 text-center text-xs uppercase tracking-[0.18em] text-[#f5f0e6]/55"
                >
                  <span>
                    {item.mediaType === 'video' ? 'Video Placeholder' : 'Image Placeholder'}
                  </span>
                  <span className="mt-2 text-[#f5f0e6]/75">{item.altText}</span>
                </div>
              ))
            ) : (
              <div className="flex aspect-[4/5] w-full items-center justify-center border border-[#f5f0e6]/15 bg-[#181614] p-8 text-center text-xs uppercase tracking-[0.18em] text-[#f5f0e6]/50">
                Full-Width Product Photography Placeholder
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-wrap gap-2">
              {product.collections.map((c) => (
                <span
                  key={c.id}
                  className="border border-[#f5f0e6]/25 px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] text-[#f5f0e6]/75"
                >
                  {c.title}
                </span>
              ))}
            </div>

            <h1 className="mt-4 text-3xl font-light tracking-wide">{product.title}</h1>
            <p className="mt-4 text-sm leading-relaxed text-[#f5f0e6]/80">{product.description}</p>

            <section className="mt-8 border-t border-[#f5f0e6]/15 pt-6">
              <h2 className="text-xs uppercase tracking-[0.2em] text-[#f5f0e6]/60">Variants</h2>
              <div className="mt-3 space-y-3">
                {product.variants.map((variant) => (
                  <div
                    key={variant.id}
                    className="flex items-center justify-between border border-[#f5f0e6]/20 bg-[#121110] px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium">{variant.title}</p>
                      <p className="text-xs text-[#f5f0e6]/55">SKU: {variant.sku}</p>
                      {variant.attributes && Object.keys(variant.attributes).length > 0 ? (
                        <p className="mt-1 text-xs text-[#f5f0e6]/65">
                          {Object.entries(variant.attributes)
                            .map(([k, v]) => `${k}: ${String(v)}`)
                            .join(' · ')}
                        </p>
                      ) : null}
                    </div>
                    <div className="text-right">
                      <p className="text-sm">{formatInrFromPaise(variant.pricePaise)}</p>
                      {variant.mrpPaise !== null && variant.mrpPaise > variant.pricePaise ? (
                        <p className="text-xs text-[#f5f0e6]/50 line-through">
                          {formatInrFromPaise(variant.mrpPaise)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {product.specifications && Object.keys(product.specifications).length > 0 ? (
              <section className="mt-8 border-t border-[#f5f0e6]/15 pt-6">
                <h2 className="text-xs uppercase tracking-[0.2em] text-[#f5f0e6]/60">
                  Specifications
                </h2>
                <dl className="mt-3 divide-y divide-[#f5f0e6]/10 border border-[#f5f0e6]/15">
                  {Object.entries(product.specifications).map(([key, value]) => (
                    <div key={key} className="flex justify-between px-4 py-2.5 text-sm">
                      <dt className="text-[#f5f0e6]/60">{key}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
          </div>
        </div>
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
