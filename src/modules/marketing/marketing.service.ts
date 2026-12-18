import 'server-only';
import { AppError } from '@/lib/api-error';
import {
  requireAdminWithMfa,
  requireVerifiedUser,
  type IdentityDependencies,
} from '@/modules/identity/identity.service';
import { prismaMarketingRepository, type MarketingRepository } from './marketing.repository';
import type {
  CreateReviewInput,
  ReviewDto,
  ReviewStatus,
  WishlistItemDto,
} from './marketing.types';

export interface MarketingDependencies {
  repository: MarketingRepository;
  identityDeps?: IdentityDependencies;
}

const defaultDeps: MarketingDependencies = {
  repository: prismaMarketingRepository,
};

export async function listOwnWishlist(
  params: { cursor?: string; limit?: number } = {},
  deps: MarketingDependencies = defaultDeps,
): Promise<{ items: WishlistItemDto[]; nextCursor: string | null }> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 20)), 50);
  return deps.repository.listWishlist(auth.userId, { cursor: params.cursor, limit });
}

export async function addOwnWishlistItem(
  variantId: string,
  deps: MarketingDependencies = defaultDeps,
): Promise<WishlistItemDto> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  return deps.repository.addWishlistItem(auth.userId, variantId);
}

export async function removeOwnWishlistItem(
  wishlistId: string,
  deps: MarketingDependencies = defaultDeps,
): Promise<void> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  const deleted = await deps.repository.deleteWishlistItem(auth.userId, wishlistId);
  if (!deleted) {
    throw new AppError(404, 'NOT_FOUND', 'Wishlist item not found.');
  }
}

export async function submitVerifiedReview(
  input: CreateReviewInput,
  deps: MarketingDependencies = defaultDeps,
): Promise<ReviewDto> {
  const auth = await requireVerifiedUser(deps.identityDeps);
  return deps.repository.createVerifiedReview(auth.userId, input);
}

export async function listApprovedProductReviews(
  params: { productId: string; cursor?: string; limit?: number },
  deps: MarketingDependencies = defaultDeps,
): Promise<{ items: ReviewDto[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 20)), 50);
  return deps.repository.listApprovedReviews({
    productId: params.productId,
    cursor: params.cursor,
    limit,
  });
}

export async function listReviewsForAdmin(
  params: { status?: ReviewStatus; cursor?: string; limit?: number } = {},
  deps: MarketingDependencies = defaultDeps,
): Promise<{ items: ReviewDto[]; nextCursor: string | null }> {
  await requireAdminWithMfa(deps.identityDeps);
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 25)), 50);
  return deps.repository.listReviewsForAdmin({
    status: params.status,
    cursor: params.cursor,
    limit,
  });
}

export async function moderateReviewForAdmin(
  reviewId: string,
  status: 'approved' | 'rejected',
  deps: MarketingDependencies = defaultDeps,
): Promise<ReviewDto> {
  const admin = await requireAdminWithMfa(deps.identityDeps);
  const updated = await deps.repository.moderateReview({
    reviewId,
    status,
    actorId: admin.userId,
    actorRole: admin.role,
  });
  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Review not found.');
  }
  return updated;
}
