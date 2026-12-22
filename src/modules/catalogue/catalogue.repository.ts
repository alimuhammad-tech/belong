import 'server-only';
import { Prisma } from '@/generated/prisma/client';
import { AppError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import type { UserRole } from '@/modules/identity/identity.types';
import type {
  CollectionDto,
  CreateProductInput,
  ListProductsQuery,
  PaginatedProductsDto,
  ProductDto,
  ProductStatus,
  UpdateProductInput,
} from './catalogue.types';

const productInclude = {
  variants: { orderBy: { createdAt: 'asc' as const } },
  media: { orderBy: { sortOrder: 'asc' as const } },
  collections: {
    include: { collection: true },
    orderBy: { collection: { sortOrder: 'asc' as const } },
  },
};

type ProductWithRelations = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

function toProductDto(row: ProductWithRelations): ProductDto {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    status: row.status,
    specifications: (row.specifications as Record<string, string> | null) ?? null,
    collections: row.collections.map((pc) => ({
      id: pc.collection.id,
      slug: pc.collection.slug,
      title: pc.collection.title,
      description: pc.collection.description,
    })),
    variants: row.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      title: v.title,
      pricePaise: Number(v.pricePaise),
      mrpPaise: v.mrpPaise !== null ? Number(v.mrpPaise) : null,
      attributes: (v.attributes as Record<string, string | number | boolean> | null) ?? null,
    })),
    media: row.media.map((m) => ({
      id: m.id,
      objectKey: m.objectKey,
      altText: m.altText,
      mediaType: m.mediaType,
      sortOrder: m.sortOrder,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export interface CatalogueAuditContext {
  actorId: string;
  actorRole: UserRole;
}

export interface RelatedProductSummary {
  id: string;
  slug: string;
  title: string;
  pricePaise: number | null;
  media: { objectKey: string; altText: string | null } | null;
}

export interface CatalogueRepository {
  listProducts(
    query: ListProductsQuery,
    forcedStatus?: ProductStatus,
  ): Promise<PaginatedProductsDto>;
  findProductBySlug(slug: string, forcedStatus?: ProductStatus): Promise<ProductDto | null>;
  findRelatedProducts(
    excludeProductId: string,
    collectionSlug?: string,
    limit?: number,
  ): Promise<RelatedProductSummary[]>;
  listCollections(): Promise<CollectionDto[]>;
  createProduct(input: CreateProductInput, audit?: CatalogueAuditContext): Promise<ProductDto>;
  updateProduct(
    id: string,
    input: UpdateProductInput,
    audit?: CatalogueAuditContext,
  ): Promise<ProductDto | null>;
}

export const prismaCatalogueRepository: CatalogueRepository = {
  async listProducts(query, forcedStatus) {
    const db = getDb();
    const statusFilter = forcedStatus ?? query.status;

    let searchIds: string[] | undefined;
    if (query.q) {
      // Uses products_search_gin_idx (GIN to_tsvector) instead of sequential ILIKE scans.
      const matches = await db.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM "products"
        WHERE to_tsvector('english', coalesce("title", '') || ' ' || coalesce("description", ''))
          @@ plainto_tsquery('english', ${query.q})
      `;
      if (matches.length === 0) {
        return { items: [], nextCursor: null };
      }
      searchIds = matches.map((m) => m.id);
    }

    const where: Prisma.ProductWhereInput = {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(searchIds ? { id: { in: searchIds } } : {}),
      ...(query.collection
        ? { collections: { some: { collection: { slug: query.collection } } } }
        : {}),
    };

    const rows = await db.product.findMany({
      where,
      include: productInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > query.limit;
    const sliced = hasMore ? rows.slice(0, query.limit) : rows;
    const last = sliced.at(-1);

    return {
      items: sliced.map(toProductDto),
      nextCursor: hasMore && last ? last.id : null,
    };
  },

  async findProductBySlug(slug, forcedStatus) {
    const db = getDb();
    const row = await db.product.findFirst({
      where: {
        slug,
        ...(forcedStatus ? { status: forcedStatus } : {}),
      },
      include: productInclude,
    });
    return row ? toProductDto(row) : null;
  },

  async findRelatedProducts(excludeProductId, collectionSlug, limit = 3) {
    const db = getDb();
    const rows = await db.product.findMany({
      where: {
        status: 'published',
        id: { not: excludeProductId },
        ...(collectionSlug ? { collections: { some: { collection: { slug: collectionSlug } } } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        slug: true,
        title: true,
        variants: {
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { pricePaise: true },
        },
        media: {
          orderBy: { sortOrder: 'asc' },
          take: 1,
          select: { objectKey: true, altText: true },
        },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      pricePaise: row.variants[0] ? Number(row.variants[0].pricePaise) : null,
      media: row.media[0]
        ? { objectKey: row.media[0].objectKey, altText: row.media[0].altText }
        : null,
    }));
  },

  async listCollections() {
    const db = getDb();
    return db.collection.findMany({
      orderBy: { sortOrder: 'asc' },
      select: { id: true, slug: true, title: true, description: true },
    });
  },

  async createProduct(input, audit) {
    const db = getDb();
    const uniqueCollectionSlugs = Array.from(new Set(input.collectionSlugs));

    try {
      return await db.$transaction(async (tx) => {
        const collections =
          uniqueCollectionSlugs.length > 0
            ? await tx.collection.findMany({
                where: { slug: { in: uniqueCollectionSlugs } },
                select: { id: true, slug: true },
              })
            : [];

        if (collections.length !== uniqueCollectionSlugs.length) {
          throw new AppError(
            422,
            'UNPROCESSABLE_ENTITY',
            'One or more collection slugs do not exist.',
          );
        }

        const created = await tx.product.create({
          data: {
            slug: input.slug,
            title: input.title,
            description: input.description,
            status: input.status,
            ...(input.specifications ? { specifications: input.specifications } : {}),
            variants: {
              create: input.variants.map((v) => ({
                sku: v.sku,
                title: v.title,
                pricePaise: BigInt(v.pricePaise),
                mrpPaise:
                  v.mrpPaise !== undefined && v.mrpPaise !== null ? BigInt(v.mrpPaise) : null,
                ...(v.attributes ? { attributes: v.attributes } : {}),
              })),
            },
            media: {
              create: input.media.map((m) => ({
                objectKey: m.objectKey,
                altText: m.altText,
                mediaType: m.mediaType,
                sortOrder: m.sortOrder,
              })),
            },
            collections: {
              create: collections.map((c) => ({ collectionId: c.id })),
            },
          },
          include: productInclude,
        });

        if (audit) {
          await tx.auditLog.create({
            data: {
              entityType: 'product',
              entityId: created.id,
              action: 'product.created',
              actorId: audit.actorId,
              actorRole: audit.actorRole,
              metadata: { slug: created.slug, status: created.status },
            },
          });
        }

        return toProductDto(created);
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new AppError(409, 'CONFLICT', 'Product slug or variant SKU already exists.');
      }
      throw error;
    }
  },

  async updateProduct(id, input, audit) {
    const db = getDb();
    try {
      return await db.$transaction(async (tx) => {
        const existing = await tx.product.findUnique({ where: { id }, select: { id: true } });
        if (!existing) {
          return null;
        }

        if (input.collectionSlugs) {
          const uniqueCollectionSlugs = Array.from(new Set(input.collectionSlugs));
          const collections =
            uniqueCollectionSlugs.length > 0
              ? await tx.collection.findMany({
                  where: { slug: { in: uniqueCollectionSlugs } },
                  select: { id: true },
                })
              : [];

          if (collections.length !== uniqueCollectionSlugs.length) {
            throw new AppError(
              422,
              'UNPROCESSABLE_ENTITY',
              'One or more collection slugs do not exist.',
            );
          }

          await tx.productCollection.deleteMany({ where: { productId: id } });
          if (collections.length > 0) {
            await tx.productCollection.createMany({
              data: collections.map((c) => ({ productId: id, collectionId: c.id })),
            });
          }
        }

        if (input.variantUpdates) {
          for (const variant of input.variantUpdates) {
            const current = await tx.variant.findFirst({
              where: { id: variant.id, productId: id },
              select: { id: true, pricePaise: true, mrpPaise: true },
            });
            if (!current) {
              throw new AppError(404, 'NOT_FOUND', 'Variant not found for this product.');
            }
            const nextPrice =
              variant.pricePaise !== undefined ? BigInt(variant.pricePaise) : current.pricePaise;
            const nextMrp =
              variant.mrpPaise !== undefined
                ? variant.mrpPaise !== null
                  ? BigInt(variant.mrpPaise)
                  : null
                : current.mrpPaise;
            if (nextMrp !== null && nextMrp < nextPrice) {
              throw new AppError(
                422,
                'UNPROCESSABLE_ENTITY',
                'mrpPaise must be greater than or equal to pricePaise.',
              );
            }

            await tx.variant.update({
              where: { id: variant.id },
              data: {
                ...(variant.title !== undefined ? { title: variant.title } : {}),
                ...(variant.pricePaise !== undefined
                  ? { pricePaise: BigInt(variant.pricePaise) }
                  : {}),
                ...(variant.mrpPaise !== undefined
                  ? { mrpPaise: variant.mrpPaise !== null ? BigInt(variant.mrpPaise) : null }
                  : {}),
                ...(variant.attributes !== undefined ? { attributes: variant.attributes } : {}),
              },
            });
          }
        }

        if (input.newVariants && input.newVariants.length > 0) {
          await tx.variant.createMany({
            data: input.newVariants.map((v) => ({
              productId: id,
              sku: v.sku,
              title: v.title,
              pricePaise: BigInt(v.pricePaise),
              mrpPaise: v.mrpPaise !== undefined && v.mrpPaise !== null ? BigInt(v.mrpPaise) : null,
              ...(v.attributes ? { attributes: v.attributes } : {}),
            })),
          });
        }

        if (input.media) {
          await tx.media.deleteMany({ where: { productId: id } });
          if (input.media.length > 0) {
            await tx.media.createMany({
              data: input.media.map((m) => ({
                productId: id,
                objectKey: m.objectKey,
                altText: m.altText,
                mediaType: m.mediaType,
                sortOrder: m.sortOrder,
              })),
            });
          }
        }

        const row = await tx.product.update({
          where: { id },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.specifications !== undefined ? { specifications: input.specifications } : {}),
          },
          include: productInclude,
        });

        if (audit) {
          await tx.auditLog.create({
            data: {
              entityType: 'product',
              entityId: row.id,
              action: input.status === 'archived' ? 'product.archived' : 'product.updated',
              actorId: audit.actorId,
              actorRole: audit.actorRole,
              metadata: { status: row.status },
            },
          });
        }

        return toProductDto(row);
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new AppError(409, 'CONFLICT', 'Product slug or variant SKU already exists.');
      }
      throw error;
    }
  },
};
