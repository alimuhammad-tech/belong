import 'server-only';
import { cache } from 'react';
import { AppError } from '@/lib/api-error';
import {
  requireAdminWithMfa,
  type IdentityDependencies,
} from '@/modules/identity/identity.service';
import {
  prismaCatalogueRepository,
  type CatalogueRepository,
  type RelatedProductSummary,
} from './catalogue.repository';
import type {
  CollectionDto,
  CreateProductInput,
  ListProductsQuery,
  PaginatedProductsDto,
  ProductDto,
  UpdateProductInput,
} from './catalogue.types';

export interface CatalogueDependencies {
  repository: CatalogueRepository;
  identityDeps?: IdentityDependencies;
}

const defaultDeps: CatalogueDependencies = {
  repository: prismaCatalogueRepository,
};

/**
 * Lists published products only for the public storefront (S03 / T03).
 */
export async function listPublicProducts(
  query: ListProductsQuery,
  deps: CatalogueDependencies = defaultDeps,
): Promise<PaginatedProductsDto> {
  return deps.repository.listProducts(query, 'published');
}

/**
 * Fetches a single published product by slug; draft/archived products return 404 (S03 / T03).
 */
export async function getPublicProductBySlug(
  slug: string,
  deps: CatalogueDependencies = defaultDeps,
): Promise<ProductDto> {
  const product = await deps.repository.findProductBySlug(slug, 'published');
  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found.');
  }
  return product;
}

/**
 * Request-memoized product lookup to avoid duplicate DB queries between generateMetadata and page render.
 */
export const getCachedPublicProductBySlug = cache(async (slug: string): Promise<ProductDto> => {
  return getPublicProductBySlug(slug);
});

export async function listRelatedPublicProducts(
  excludeProductId: string,
  collectionSlug?: string,
  limit = 3,
  deps: CatalogueDependencies = defaultDeps,
): Promise<RelatedProductSummary[]> {
  return deps.repository.findRelatedProducts(excludeProductId, collectionSlug, limit);
}

export const listCachedPublicCollections = cache(async (): Promise<CollectionDto[]> => {
  return listPublicCollections();
});

export async function listPublicCollections(
  deps: CatalogueDependencies = defaultDeps,
): Promise<CollectionDto[]> {
  return deps.repository.listCollections();
}

export async function listAdminProducts(
  query: ListProductsQuery,
  deps: CatalogueDependencies = defaultDeps,
): Promise<PaginatedProductsDto> {
  await requireAdminWithMfa(deps.identityDeps);
  return deps.repository.listProducts(query);
}

export async function createAdminProduct(
  input: CreateProductInput,
  deps: CatalogueDependencies = defaultDeps,
): Promise<ProductDto> {
  const admin = await requireAdminWithMfa(deps.identityDeps);
  return deps.repository.createProduct(input, {
    actorId: admin.userId,
    actorRole: admin.role,
  });
}

export async function updateAdminProduct(
  id: string,
  input: UpdateProductInput,
  deps: CatalogueDependencies = defaultDeps,
): Promise<ProductDto> {
  const admin = await requireAdminWithMfa(deps.identityDeps);
  const updated = await deps.repository.updateProduct(id, input, {
    actorId: admin.userId,
    actorRole: admin.role,
  });
  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found.');
  }
  return updated;
}
