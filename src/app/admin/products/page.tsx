import Link from 'next/link';
import { AdminProductsClient } from '@/components/AdminProductsClient';
import { AdminRestrictedState, AdminShell } from '@/components/AdminShell';
import {
  listAdminProducts,
  listProductsQuerySchema,
  listPublicCollections,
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
    return <AdminRestrictedState />;
  }

  const params = await searchParams;
  const parsed = listProductsQuerySchema.safeParse({
    q: params.q || undefined,
    status: params.status || undefined,
    cursor: params.cursor || undefined,
    limit: 25,
  });

  const [page, collections] = await Promise.all([
    parsed.success
      ? listAdminProducts(parsed.data)
      : Promise.resolve({ items: [], nextCursor: null }),
    listPublicCollections().catch(() => []),
  ]);

  const nextParams = new URLSearchParams();
  if (params.q) nextParams.set('q', params.q);
  if (params.status) nextParams.set('status', params.status);
  if (page.nextCursor) nextParams.set('cursor', page.nextCursor);

  return (
    <AdminShell
      activePath="/admin/products"
      title="Products & Media"
      subtitle="Create, edit, publish products, and upload media to Cloudflare R2."
      actions={
        <form method="GET" action="/admin/products" className="flex flex-wrap gap-2">
          <input
            type="search"
            name="q"
            defaultValue={params.q ?? ''}
            placeholder="Search SKU or title..."
            aria-label="Search admin products"
            className="border border-[#f5f0e6]/25 bg-[#141414] px-3 py-2 text-xs text-[#f5f0e6] placeholder:text-[#b5afa4]"
          />
          <button
            type="submit"
            className="border border-[#f5f0e6] px-4 py-2 text-xs uppercase tracking-[0.14em] hover:bg-[#f5f0e6] hover:text-[#0b0b0b]"
          >
            Search
          </button>
        </form>
      }
    >
      <AdminProductsClient initialProducts={page.items} collections={collections} />

      {page.nextCursor ? (
        <div className="mt-6 flex justify-end">
          <Link
            href={`/admin/products?${nextParams.toString()}`}
            className="border border-[#f5f0e6]/30 px-4 py-2 text-xs uppercase tracking-[0.16em] hover:border-[#f5f0e6]"
          >
            Next Page →
          </Link>
        </div>
      ) : null}
    </AdminShell>
  );
}
