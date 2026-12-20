import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { resolveMediaUrl } from '@/lib/media-url';
import {
  formatInrFromPaise,
  listProductsQuerySchema,
  listPublicCollections,
  listPublicProducts,
  type CollectionDto,
  type PaginatedProductsDto,
} from '@/modules/catalogue';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Catalogue',
  description: 'Browse BELONG Entry and Core bag collections.',
  alternates: { canonical: '/products' },
  openGraph: {
    title: 'Catalogue',
    description: 'Browse BELONG Entry and Core bag collections.',
    url: '/products',
  },
};

interface ProductsPageProps {
  searchParams: Promise<{
    collection?: string;
    q?: string;
    cursor?: string;
  }>;
}

async function loadProductsData(rawParams: {
  collection?: string;
  q?: string;
  cursor?: string;
}): Promise<{
  page: PaginatedProductsDto;
  collections: CollectionDto[];
  dbError: boolean;
}> {
  const parsed = listProductsQuerySchema.safeParse({
    collection: rawParams.collection || undefined,
    q: rawParams.q || undefined,
    cursor: rawParams.cursor || undefined,
    limit: 12,
  });
  if (!parsed.success) {
    return { page: { items: [], nextCursor: null }, collections: [], dbError: false };
  }
  try {
    const [page, collections] = await Promise.all([
      listPublicProducts(parsed.data),
      listPublicCollections(),
    ]);
    return { page, collections, dbError: false };
  } catch {
    return { page: { items: [], nextCursor: null }, collections: [], dbError: true };
  }
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const params = await searchParams;
  const { page, collections, dbError } = await loadProductsData(params);
  const filterCollections =
    collections.length > 0
      ? collections
      : [
          { id: 'entry', slug: 'entry', title: 'Entry', description: null },
          { id: 'core', slug: 'core', title: 'Core', description: null },
        ];

  const nextParams = new URLSearchParams();
  if (params.collection) nextParams.set('collection', params.collection);
  if (params.q) nextParams.set('q', params.q);
  if (page.nextCursor) nextParams.set('cursor', page.nextCursor);

  const activeCollection = params.collection
    ? filterCollections.find((c) => c.slug === params.collection)
    : undefined;

  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader collections={collections} />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-6 border-b border-[#111111]/15 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-[#57524b]">Storefront</p>
            <h1 className="mt-1 text-3xl font-medium uppercase tracking-tight">
              {activeCollection ? `${activeCollection.title} Collection` : 'All Bags'}
            </h1>
          </div>

          <form method="GET" action="/products" className="flex flex-wrap gap-2">
            {params.collection ? (
              <input type="hidden" name="collection" value={params.collection} />
            ) : null}
            <input
              type="search"
              name="q"
              defaultValue={params.q ?? ''}
              placeholder="Search bags..."
              aria-label="Search products"
              className="border border-[#111111]/25 bg-white/70 px-3 py-2 text-sm text-[#111111] placeholder:text-[#57524b] focus:border-[#111111]"
            />
            <button
              type="submit"
              className="border border-[#111111] bg-[#111111] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#f5f0e6] hover:bg-transparent hover:text-[#111111]"
            >
              Search
            </button>
          </form>
        </div>

        <div className="mt-5 flex flex-wrap gap-3 text-xs uppercase tracking-[0.16em]">
          <Link
            href="/products"
            className={`border px-4 py-2 ${!params.collection ? 'border-[#111111] bg-[#111111] text-[#f5f0e6]' : 'border-[#111111]/25 text-[#111111]/80 hover:border-[#111111]'}`}
          >
            All
          </Link>
          {filterCollections.map((col) => (
            <Link
              key={col.slug}
              href={`/products?collection=${encodeURIComponent(col.slug)}`}
              className={`border px-4 py-2 ${params.collection === col.slug ? 'border-[#111111] bg-[#111111] text-[#f5f0e6]' : 'border-[#111111]/25 text-[#111111]/80 hover:border-[#111111]'}`}
            >
              {col.title}
            </Link>
          ))}
        </div>

        {dbError ? (
          <p className="mt-10 text-sm text-[#57524b]">
            Catalogue unavailable right now. Please try again in a moment.
          </p>
        ) : page.items.length === 0 ? (
          <div className="mt-10 border border-[#111111]/15 bg-[#ebe3d5] p-10 text-center">
            <p className="text-sm text-[#57524b]">No published products match this filter.</p>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {page.items.map((product) => {
              const primaryVariant = product.variants[0];
              const mediaUrl = resolveMediaUrl(product.media[0]?.objectKey);
              const mediaAlt = product.media[0]?.altText ?? product.title;
              return (
                <Link
                  key={product.id}
                  href={`/products/${product.slug}`}
                  className="group border border-[#111111]/15 bg-[#ebe3d5]/60 transition hover:border-[#111111]/55"
                >
                  <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden border-b border-[#111111]/10 bg-[#e6ddd0]">
                    {mediaUrl ? (
                      <Image
                        src={mediaUrl}
                        alt={mediaAlt}
                        fill
                        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <span className="p-6 text-center text-xs uppercase tracking-[0.18em] text-[#57524b] transition-transform duration-500 group-hover:scale-[1.03]">
                        {mediaAlt}
                      </span>
                    )}
                  </div>
                  <div className="p-5">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-[#57524b]">
                      {product.collections[0]?.title ?? 'BELONG'}
                    </p>
                    <h2 className="mt-1 text-base font-medium uppercase tracking-wide">
                      {product.title}
                    </h2>
                    <div className="mt-1.5 flex items-center justify-between text-sm text-[#111111]/85">
                      {primaryVariant ? (
                        <span>{formatInrFromPaise(primaryVariant.pricePaise)}</span>
                      ) : (
                        <span />
                      )}
                      {product.variants.length > 1 ? (
                        <span className="text-xs text-[#57524b]">
                          {product.variants.length} variants
                        </span>
                      ) : null}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {page.nextCursor ? (
          <div className="mt-10 flex justify-center">
            <Link
              href={`/products?${nextParams.toString()}`}
              className="border border-[#111111] px-6 py-3 text-xs uppercase tracking-[0.18em] text-[#111111] hover:bg-[#111111] hover:text-[#f5f0e6]"
            >
              Next Page
            </Link>
          </div>
        ) : null}
      </main>
      <StorefrontFooter />
    </div>
  );
}
