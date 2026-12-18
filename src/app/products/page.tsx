import type { Metadata } from 'next';
import Link from 'next/link';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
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

  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <StorefrontHeader collections={collections} />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-4 border-b border-[#f5f0e6]/15 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#f5f0e6]/60">Storefront</p>
            <h1 className="mt-1 text-2xl font-light tracking-wide">Catalogue</h1>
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
              className="border border-[#f5f0e6]/25 bg-[#121110] px-3 py-2 text-sm text-[#f5f0e6] placeholder:text-[#f5f0e6]/60 focus:border-[#f5f0e6]"
            />
            <button
              type="submit"
              className="border border-[#f5f0e6] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#f5f0e6] hover:bg-[#f5f0e6] hover:text-[#0b0b0b]"
            >
              Search
            </button>
          </form>
        </div>

        <div className="mt-4 flex flex-wrap gap-3 text-xs uppercase tracking-[0.16em]">
          <Link
            href="/products"
            className={`border px-3 py-1.5 ${!params.collection ? 'border-[#f5f0e6] bg-[#f5f0e6] text-[#0b0b0b]' : 'border-[#f5f0e6]/25 text-[#f5f0e6]/80'}`}
          >
            All
          </Link>
          {filterCollections.map((col) => (
            <Link
              key={col.slug}
              href={`/products?collection=${col.slug}`}
              className={`border px-3 py-1.5 ${params.collection === col.slug ? 'border-[#f5f0e6] bg-[#f5f0e6] text-[#0b0b0b]' : 'border-[#f5f0e6]/25 text-[#f5f0e6]/80'}`}
            >
              {col.title}
            </Link>
          ))}
        </div>

        {dbError ? (
          <div className="mt-10 border border-[#f5f0e6]/15 p-10 text-center text-sm text-[#f5f0e6]/70">
            Catalogue temporarily unavailable. Please try again shortly.
          </div>
        ) : page.items.length === 0 ? (
          <div className="mt-10 border border-[#f5f0e6]/15 p-10 text-center text-sm text-[#f5f0e6]/70">
            No matching published products found.
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {page.items.map((product) => {
              const primaryVariant = product.variants[0];
              return (
                <Link
                  key={product.id}
                  href={`/products/${product.slug}`}
                  className="border border-[#f5f0e6]/15 bg-[#121110] transition hover:border-[#f5f0e6]/50"
                >
                  <div className="flex aspect-[4/5] items-center justify-center border-b border-[#f5f0e6]/10 bg-[#181614] p-6 text-center text-xs uppercase tracking-[0.18em] text-[#f5f0e6]/50">
                    {product.media[0]?.altText ?? 'Product Image Placeholder'}
                  </div>
                  <div className="p-5">
                    <h2 className="text-base font-normal tracking-wide">{product.title}</h2>
                    {primaryVariant ? (
                      <p className="mt-1 text-sm text-[#f5f0e6]/75">
                        {formatInrFromPaise(primaryVariant.pricePaise)}
                      </p>
                    ) : null}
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
              className="border border-[#f5f0e6]/40 px-6 py-3 text-xs uppercase tracking-[0.18em] text-[#f5f0e6] hover:border-[#f5f0e6]"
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
