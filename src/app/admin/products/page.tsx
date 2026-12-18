import Link from 'next/link';
import {
  formatInrFromPaise,
  listAdminProducts,
  listProductsQuerySchema,
} from '@/modules/catalogue';
import { requireAdminWithMfa } from '@/modules/identity';

export const dynamic = 'force-dynamic';

interface AdminProductsPageProps {
  searchParams: Promise<{
    q?: string;
    status?: string;
    cursor?: string;
  }>;
}

export default async function AdminProductsPage({ searchParams }: AdminProductsPageProps) {
  try {
    await requireAdminWithMfa();
  } catch {
    return (
      <main
        id="main-content"
        className="flex min-h-screen flex-col items-center justify-center bg-[#0b0b0b] p-6 text-center text-[#f5f0e6]"
      >
        <h1 className="text-xl uppercase tracking-[0.2em]">Admin Access Restricted</h1>
        <p className="mt-2 text-sm text-[#f5f0e6]/70">
          Verified administrator session with multi-factor authentication (aal2) is required.
        </p>
      </main>
    );
  }

  const params = await searchParams;
  const parsed = listProductsQuerySchema.safeParse({
    q: params.q || undefined,
    status: params.status || undefined,
    cursor: params.cursor || undefined,
    limit: 25,
  });

  const page = parsed.success
    ? await listAdminProducts(parsed.data)
    : { items: [], nextCursor: null };

  const nextParams = new URLSearchParams();
  if (params.q) nextParams.set('q', params.q);
  if (params.status) nextParams.set('status', params.status);
  if (page.nextCursor) nextParams.set('cursor', page.nextCursor);

  return (
    <main id="main-content" className="min-h-screen bg-[#0b0b0b] p-6 text-[#f5f0e6]">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-4 border-b border-[#f5f0e6]/15 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#f5f0e6]/60">BELONG Admin</p>
            <h1 className="mt-1 text-2xl font-light tracking-wide">Products</h1>
          </div>

          <form method="GET" action="/products" className="flex flex-wrap gap-2">
            <input
              type="search"
              name="q"
              defaultValue={params.q ?? ''}
              placeholder="Search title/description..."
              className="border border-[#f5f0e6]/25 bg-[#121110] px-3 py-1.5 text-sm text-[#f5f0e6] placeholder:text-[#f5f0e6]/40"
            />
            <select
              name="status"
              defaultValue={params.status ?? ''}
              aria-label="Filter by status"
              className="border border-[#f5f0e6]/25 bg-[#121110] px-3 py-1.5 text-sm text-[#f5f0e6]"
            >
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
            <button
              type="submit"
              className="border border-[#f5f0e6] px-4 py-1.5 text-xs uppercase tracking-[0.16em]"
            >
              Filter
            </button>
          </form>
        </div>

        <div className="mt-6 overflow-x-auto border border-[#f5f0e6]/15">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#f5f0e6]/15 bg-[#121110] text-xs uppercase tracking-[0.14em] text-[#f5f0e6]/70">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Variants</th>
                <th className="px-4 py-3">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f5f0e6]/10">
              {page.items.map((product) => (
                <tr key={product.id}>
                  <td className="px-4 py-3">{product.title}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#f5f0e6]/70">{product.slug}</td>
                  <td className="px-4 py-3 text-xs uppercase">{product.status}</td>
                  <td className="px-4 py-3">{product.variants.length}</td>
                  <td className="px-4 py-3">
                    {product.variants[0] ? formatInrFromPaise(product.variants[0].pricePaise) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {page.nextCursor ? (
          <div className="mt-6 flex justify-end">
            <Link
              href={`/products?${nextParams.toString()}`}
              className="border border-[#f5f0e6]/40 px-4 py-2 text-xs uppercase tracking-[0.16em]"
            >
              Next Page
            </Link>
          </div>
        ) : null}
      </div>
    </main>
  );
}
