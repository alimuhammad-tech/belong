import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  getDb: vi.fn(),
}));

import { AppError } from '@/lib/api-error';
import type { IdentityDependencies } from '@/modules/identity/identity.service';
import type { CatalogueRepository } from './catalogue.repository';
import {
  createAdminProduct,
  getPublicProductBySlug,
  listAdminProducts,
  listPublicProducts,
  updateAdminProduct,
  type CatalogueDependencies,
} from './catalogue.service';
import { createProductSchema, formatInrFromPaise, type ProductDto } from './catalogue.types';

function createMemoryCatalogueDeps(isAdminMfa: boolean = true): {
  deps: CatalogueDependencies;
  auditActions: string[];
} {
  const products: ProductDto[] = [];
  const skus = new Set<string>();
  const slugs = new Set<string>();
  const auditActions: string[] = [];

  const identityDeps: IdentityDependencies = {
    getSessionUser: async () =>
      isAdminMfa
        ? { userId: 'admin-1', emailVerified: true, aal: 'aal2' }
        : { userId: 'cust-1', emailVerified: true, aal: 'aal1' },
    repository: {
      async findOrCreateCustomerProfile(userId) {
        return { id: userId, role: isAdminMfa ? 'admin' : 'customer' };
      },
      async listAddressesByUser() {
        return [];
      },
      async createAddressForUser() {
        throw new Error('not used');
      },
      async deleteAddressForUser() {
        return false;
      },
      async createAuditLog() {
        // Not called directly; audit happens atomically in repository
      },
      async listRecentAuditLogs() {
        return { items: [], nextCursor: null };
      },
    },
  };

  const repository: CatalogueRepository = {
    async listProducts(query, forcedStatus) {
      const status = forcedStatus ?? query.status;
      const filtered = products.filter((p) => (!status ? true : p.status === status));
      return { items: filtered.slice(0, query.limit), nextCursor: null };
    },
    async findProductBySlug(slug, forcedStatus) {
      return (
        products.find((p) => p.slug === slug && (!forcedStatus || p.status === forcedStatus)) ??
        null
      );
    },
    async findRelatedProducts(excludeProductId, _collectionSlug, limit = 3) {
      return products
        .filter((p) => p.status === 'published' && p.id !== excludeProductId)
        .slice(0, limit)
        .map((p) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          pricePaise: p.variants[0]?.pricePaise ?? null,
          media: p.media[0]
            ? { objectKey: p.media[0].objectKey, altText: p.media[0].altText }
            : null,
        }));
    },
    async listCollections() {
      return [];
    },
    async createProduct(input, audit) {
      if (slugs.has(input.slug)) {
        throw new AppError(409, 'CONFLICT', 'Product slug or variant SKU already exists.');
      }
      for (const v of input.variants) {
        if (skus.has(v.sku)) {
          throw new AppError(409, 'CONFLICT', 'Product slug or variant SKU already exists.');
        }
      }
      slugs.add(input.slug);
      input.variants.forEach((v) => skus.add(v.sku));

      const created: ProductDto = {
        id: `prod-${products.length + 1}`,
        slug: input.slug,
        title: input.title,
        description: input.description,
        status: input.status,
        specifications: input.specifications ?? null,
        collections: [],
        variants: input.variants.map((v, i) => ({
          id: `var-${products.length + 1}-${i}`,
          sku: v.sku,
          title: v.title,
          pricePaise: v.pricePaise,
          mrpPaise: v.mrpPaise ?? null,
          attributes: v.attributes ?? null,
        })),
        media: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      products.push(created);
      if (audit) {
        auditActions.push('product.created');
      }
      return created;
    },
    async updateProduct(id, input, audit) {
      const target = products.find((p) => p.id === id);
      if (!target) {
        return null;
      }
      if (input.status) {
        target.status = input.status;
      }
      if (input.title) {
        target.title = input.title;
      }
      if (audit) {
        auditActions.push(input.status === 'archived' ? 'product.archived' : 'product.updated');
      }
      return target;
    },
  };

  return {
    deps: { repository, identityDeps },
    auditActions,
  };
}

describe('Catalogue T03: visibility, unique SKU/slug, archiving, and MFA', () => {
  it('hides draft and archived products from public storefront queries', async () => {
    const { deps } = createMemoryCatalogueDeps(true);

    const draft = await createAdminProduct(
      {
        slug: 'draft-tote',
        title: 'Draft Tote',
        description: 'Synthetic draft',
        status: 'draft',
        collectionSlugs: [],
        variants: [{ sku: 'SYN-DRAFT-1', title: 'Default', pricePaise: 0 }],
        media: [],
      },
      deps,
    );

    const published = await createAdminProduct(
      {
        slug: 'published-tote',
        title: 'Published Tote',
        description: 'Synthetic published',
        status: 'published',
        collectionSlugs: [],
        variants: [{ sku: 'SYN-PUB-1', title: 'Default', pricePaise: 0 }],
        media: [],
      },
      deps,
    );

    const publicList = await listPublicProducts({ limit: 20 }, deps);
    expect(publicList.items.map((p) => p.slug)).toEqual(['published-tote']);

    await expect(getPublicProductBySlug('draft-tote', deps)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });

    await updateAdminProduct(published.id, { status: 'archived' }, deps);
    await expect(getPublicProductBySlug('published-tote', deps)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });

    const adminList = await listAdminProducts({ limit: 20 }, deps);
    expect(adminList.items.map((p) => p.id)).toEqual([draft.id, published.id]);
  });

  it('rejects duplicate SKU with 409 CONFLICT', async () => {
    const { deps } = createMemoryCatalogueDeps(true);

    await createAdminProduct(
      {
        slug: 'bag-one',
        title: 'Bag One',
        description: 'Synthetic',
        status: 'published',
        collectionSlugs: [],
        variants: [{ sku: 'SYN-DUP-1', title: 'Default', pricePaise: 0 }],
        media: [],
      },
      deps,
    );

    await expect(
      createAdminProduct(
        {
          slug: 'bag-two',
          title: 'Bag Two',
          description: 'Synthetic',
          status: 'published',
          collectionSlugs: [],
          variants: [{ sku: 'SYN-DUP-1', title: 'Default', pricePaise: 0 }],
          media: [],
        },
        deps,
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
    });
  });

  it('rejects non-admin/non-MFA mutations and atomically audits admin mutations', async () => {
    const nonAdmin = createMemoryCatalogueDeps(false);
    await expect(
      createAdminProduct(
        {
          slug: 'unauth-bag',
          title: 'Unauth',
          description: 'Synthetic',
          status: 'draft',
          collectionSlugs: [],
          variants: [{ sku: 'SYN-UNAUTH-1', title: 'Default', pricePaise: 0 }],
          media: [],
        },
        nonAdmin.deps,
      ),
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

    const admin = createMemoryCatalogueDeps(true);
    const created = await createAdminProduct(
      {
        slug: 'audited-bag',
        title: 'Audited',
        description: 'Synthetic',
        status: 'draft',
        collectionSlugs: [],
        variants: [{ sku: 'SYN-AUD-1', title: 'Default', pricePaise: 0 }],
        media: [],
      },
      admin.deps,
    );
    await updateAdminProduct(created.id, { status: 'archived' }, admin.deps);
    expect(admin.auditActions).toEqual(['product.created', 'product.archived']);
  });

  it('rejects mrpPaise lower than pricePaise', () => {
    const parsed = createProductSchema.safeParse({
      slug: 'invalid-mrp-bag',
      title: 'Invalid MRP',
      description: 'Synthetic',
      variants: [{ sku: 'SYN-MRP-1', title: 'Default', pricePaise: 50000, mrpPaise: 40000 }],
    });
    expect(parsed.success).toBe(false);
  });

  it('formats integer paise to INR cleanly', () => {
    expect(formatInrFromPaise(0)).toBe('₹0');
    expect(formatInrFromPaise(150000)).toBe('₹1,500');
  });
});
