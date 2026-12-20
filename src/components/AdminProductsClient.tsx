'use client';

import { useRouter } from 'next/navigation';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { formatInrFromPaise } from '@/lib/format';
import type { CollectionDto, ProductDto, ProductStatus } from '@/modules/catalogue/catalogue.types';

interface AdminProductsClientProps {
  initialProducts: ProductDto[];
  collections: CollectionDto[];
}

interface MediaDraft {
  objectKey: string;
  altText: string;
  mediaType: 'image' | 'video';
  sortOrder: number;
}

export function AdminProductsClient({ initialProducts, collections }: AdminProductsClientProps) {
  const router = useRouter();
  const [products, setProducts] = useState<ProductDto[]>(initialProducts);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProductStatus>('draft');
  const [collectionId, setCollectionId] = useState(collections[0]?.id ?? '');
  const [sku, setSku] = useState('');
  const [variantTitle, setVariantTitle] = useState('Standard');
  const [priceRupees, setPriceRupees] = useState('');
  const [mrpRupees, setMrpRupees] = useState('');
  const [media, setMedia] = useState<MediaDraft[]>([]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const presignRes = await fetch('/api/v1/admin/media/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contentType: file.type,
          sizeBytes: file.size,
          scope: 'products',
        }),
      });
      const presignData = (await presignRes.json()) as {
        uploadUrl?: string;
        objectKey?: string;
        mediaType?: 'image' | 'video';
        error?: { message?: string };
      };
      if (!presignRes.ok || !presignData.uploadUrl || !presignData.objectKey) {
        setError(presignData.error?.message ?? 'Unable to request R2 upload URL.');
        return;
      }

      const uploadRes = await fetch(presignData.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!uploadRes.ok) {
        setError('Upload to Cloudflare R2 failed.');
        return;
      }

      setMedia((prev) => [
        ...prev,
        {
          objectKey: presignData.objectKey!,
          altText: title.trim() || file.name,
          mediaType: presignData.mediaType ?? 'image',
          sortOrder: prev.length,
        },
      ]);
      setNotice(`Uploaded ${file.name} to R2.`);
    } catch {
      setError('Network error during media upload.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);

    const pricePaise = Math.round(Number(priceRupees) * 100);
    const mrpPaise = mrpRupees.trim() ? Math.round(Number(mrpRupees) * 100) : null;
    if (!Number.isFinite(pricePaise) || pricePaise < 0) {
      setError('Enter a valid price in INR.');
      setSaving(false);
      return;
    }

    try {
      const res = await fetch('/api/v1/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          slug: slug.trim(),
          description: description.trim(),
          status,
          collectionIds: collectionId ? [collectionId] : [],
          variants: [
            {
              sku: sku.trim(),
              title: variantTitle.trim(),
              pricePaise,
              mrpPaise,
            },
          ],
          media,
        }),
      });
      const data = (await res.json()) as {
        product?: ProductDto;
        error?: { message?: string };
      };
      if (!res.ok || !data.product) {
        setError(data.error?.message ?? 'Unable to create product.');
        return;
      }

      setProducts((prev) => [data.product!, ...prev]);
      setShowCreate(false);
      setTitle('');
      setSlug('');
      setDescription('');
      setSku('');
      setVariantTitle('Standard');
      setPriceRupees('');
      setMrpRupees('');
      setMedia([]);
      setNotice(`Created ${data.product.title}.`);
      router.refresh();
    } catch {
      setError('Network error while creating product.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusToggle = async (product: ProductDto, nextStatus: ProductStatus) => {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { product?: ProductDto; error?: { message?: string } };
      if (!res.ok || !data.product) {
        setError(data.error?.message ?? 'Unable to update product status.');
        return;
      }
      setProducts((prev) => prev.map((p) => (p.id === product.id ? data.product! : p)));
      setNotice(`Updated ${product.title} to ${nextStatus}.`);
      router.refresh();
    } catch {
      setError('Network error while updating product status.');
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#b5afa4]">{products.length} products shown</p>
        <button
          type="button"
          onClick={() => setShowCreate((prev) => !prev)}
          className="border border-[#f5f0e6] bg-[#f5f0e6] px-4 py-2 text-xs font-medium uppercase tracking-[0.16em] text-[#0b0b0b] hover:bg-transparent hover:text-[#f5f0e6]"
        >
          {showCreate ? 'Close Form' : '+ New Product'}
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-4 border border-red-400/40 bg-red-950/40 p-3 text-xs text-red-200"
        >
          {error}
        </p>
      ) : null}

      {notice ? (
        <p className="mt-4 border border-emerald-400/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">
          {notice}
        </p>
      ) : null}

      {showCreate ? (
        <form
          onSubmit={(e) => void handleCreateProduct(e)}
          className="mt-6 grid gap-4 border border-[#f5f0e6]/20 bg-[#141414] p-6 sm:grid-cols-2"
        >
          <div>
            <label
              htmlFor="prod-title"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              Product Title
            </label>
            <input
              id="prod-title"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!slug) {
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, ''),
                  );
                }
              }}
              className="mt-1 w-full border border-[#f5f0e6]/25 bg-[#0b0b0b] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="prod-slug"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              Slug
            </label>
            <input
              id="prod-slug"
              required
              pattern="[a-z0-9-]+"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="mt-1 w-full border border-[#f5f0e6]/25 bg-[#0b0b0b] px-3 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="prod-desc"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              Description
            </label>
            <textarea
              id="prod-desc"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full border border-[#f5f0e6]/25 bg-[#0b0b0b] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="prod-collection"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              Collection
            </label>
            <select
              id="prod-collection"
              value={collectionId}
              onChange={(e) => setCollectionId(e.target.value)}
              className="mt-1 w-full border border-[#f5f0e6]/25 bg-[#0b0b0b] px-3 py-2 text-xs"
            >
              <option value="">None</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="prod-status"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              Status
            </label>
            <select
              id="prod-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProductStatus)}
              className="mt-1 w-full border border-[#f5f0e6]/25 bg-[#0b0b0b] px-3 py-2 text-xs"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="prod-sku"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              Primary SKU
            </label>
            <input
              id="prod-sku"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="mt-1 w-full border border-[#f5f0e6]/25 bg-[#0b0b0b] px-3 py-2 text-xs uppercase"
            />
          </div>

          <div>
            <label
              htmlFor="prod-var-title"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              Variant Label
            </label>
            <input
              id="prod-var-title"
              required
              value={variantTitle}
              onChange={(e) => setVariantTitle(e.target.value)}
              className="mt-1 w-full border border-[#f5f0e6]/25 bg-[#0b0b0b] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="prod-price"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              Price (INR)
            </label>
            <input
              id="prod-price"
              type="number"
              min="0"
              step="1"
              required
              value={priceRupees}
              onChange={(e) => setPriceRupees(e.target.value)}
              className="mt-1 w-full border border-[#f5f0e6]/25 bg-[#0b0b0b] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="prod-mrp"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              MRP (INR, optional)
            </label>
            <input
              id="prod-mrp"
              type="number"
              min="0"
              step="1"
              value={mrpRupees}
              onChange={(e) => setMrpRupees(e.target.value)}
              className="mt-1 w-full border border-[#f5f0e6]/25 bg-[#0b0b0b] px-3 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="prod-media"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#b5afa4]"
            >
              Product Media (Cloudflare R2 Upload — WebP / AVIF / JPG / PNG / MP4)
            </label>
            <input
              id="prod-media"
              type="file"
              accept="image/webp,image/avif,image/jpeg,image/png,video/mp4"
              disabled={uploading}
              onChange={(e) => void handleFileUpload(e)}
              className="mt-2 block w-full text-xs text-[#f5f0e6]/80 file:mr-3 file:border file:border-[#f5f0e6]/30 file:bg-[#0b0b0b] file:px-3 file:py-1.5 file:text-xs file:text-[#f5f0e6]"
            />
            {uploading ? (
              <p className="mt-1 text-[11px] text-[#b5afa4]">Uploading to Cloudflare R2...</p>
            ) : null}
            {media.length > 0 ? (
              <ul className="mt-2 space-y-1 text-[11px] text-[#f5f0e6]/80">
                {media.map((m) => (
                  <li key={m.objectKey}>
                    ✓ {m.objectKey} ({m.mediaType})
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={saving || uploading}
            className="bg-[#f5f0e6] px-5 py-3 text-xs font-medium uppercase tracking-[0.18em] text-[#0b0b0b] disabled:opacity-50 sm:col-span-2"
          >
            {saving ? 'Saving Product...' : 'Create Product'}
          </button>
        </form>
      ) : null}

      <div className="mt-6 overflow-x-auto border border-[#f5f0e6]/15">
        <table className="w-full min-w-[700px] border-collapse text-left text-xs">
          <thead className="border-b border-[#f5f0e6]/15 bg-[#141414] uppercase tracking-[0.14em] text-[#b5afa4]">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Variants</th>
              <th className="px-4 py-3">Starting Price</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f5f0e6]/10">
            {products.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#b5afa4]">
                  No products found.
                </td>
              </tr>
            ) : (
              products.map((p) => {
                const firstVariant = p.variants[0];
                return (
                  <tr key={p.id} className="hover:bg-[#141414]/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#f5f0e6]">{p.title}</p>
                      <p className="text-[11px] text-[#b5afa4]">{p.slug}</p>
                    </td>
                    <td className="px-4 py-3 uppercase tracking-[0.12em]">{p.status}</td>
                    <td className="px-4 py-3">{p.variants.length}</td>
                    <td className="px-4 py-3">
                      {firstVariant ? formatInrFromPaise(firstVariant.pricePaise) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {p.status !== 'published' ? (
                          <button
                            type="button"
                            onClick={() => void handleStatusToggle(p, 'published')}
                            className="border border-[#f5f0e6]/30 px-2.5 py-1 text-[11px] uppercase tracking-[0.12em] hover:border-[#f5f0e6]"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleStatusToggle(p, 'draft')}
                            className="border border-[#f5f0e6]/20 px-2.5 py-1 text-[11px] uppercase tracking-[0.12em] text-[#b5afa4] hover:border-[#f5f0e6] hover:text-[#f5f0e6]"
                          >
                            Unpublish
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
