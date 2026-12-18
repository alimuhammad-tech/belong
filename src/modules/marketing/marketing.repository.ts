import 'server-only';
import { Prisma } from '@/generated/prisma/client';
import { AppError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import type { UserRole } from '@/modules/identity/identity.types';
import type {
  CreateReviewInput,
  ReviewDto,
  ReviewStatus,
  WishlistItemDto,
} from './marketing.types';

export interface MarketingRepository {
  listWishlist(
    userId: string,
    params?: { cursor?: string; limit?: number },
  ): Promise<{ items: WishlistItemDto[]; nextCursor: string | null }>;
  addWishlistItem(userId: string, variantId: string): Promise<WishlistItemDto>;
  deleteWishlistItem(userId: string, wishlistId: string): Promise<boolean>;
  createVerifiedReview(userId: string, input: CreateReviewInput): Promise<ReviewDto>;
  listApprovedReviews(params: {
    productId: string;
    cursor?: string;
    limit: number;
  }): Promise<{ items: ReviewDto[]; nextCursor: string | null }>;
  listReviewsForAdmin(params: {
    status?: ReviewStatus;
    cursor?: string;
    limit: number;
  }): Promise<{ items: ReviewDto[]; nextCursor: string | null }>;
  moderateReview(params: {
    reviewId: string;
    status: 'approved' | 'rejected';
    actorId: string;
    actorRole: UserRole;
  }): Promise<ReviewDto | null>;
}

export const prismaMarketingRepository: MarketingRepository = {
  async listWishlist(userId, params) {
    const db = getDb();
    const limit = Math.min(Math.max(1, Math.trunc(params?.limit ?? 20)), 50);
    const rows = await db.wishlistItem.findMany({
      where: { userId, variant: { product: { status: 'published' } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(params?.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      include: { variant: { include: { product: true } } },
    });

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced.at(-1);

    return {
      items: sliced.map((r) => ({
        id: r.id,
        variantId: r.variantId,
        sku: r.variant.sku,
        productSlug: r.variant.product.slug,
        productTitle: r.variant.product.title,
        variantTitle: r.variant.title,
        pricePaise: Number(r.variant.pricePaise),
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: hasMore && last ? last.id : null,
    };
  },

  async addWishlistItem(userId, variantId) {
    const db = getDb();
    const variant = await db.variant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });
    if (!variant || variant.product.status !== 'published') {
      throw new AppError(404, 'NOT_FOUND', 'Product variant not found.');
    }

    const row = await db.wishlistItem.upsert({
      where: { userId_variantId: { userId, variantId } },
      update: {},
      create: { userId, variantId },
      include: { variant: { include: { product: true } } },
    });

    return {
      id: row.id,
      variantId: row.variantId,
      sku: row.variant.sku,
      productSlug: row.variant.product.slug,
      productTitle: row.variant.product.title,
      variantTitle: row.variant.title,
      pricePaise: Number(row.variant.pricePaise),
      createdAt: row.createdAt.toISOString(),
    };
  },

  async deleteWishlistItem(userId, wishlistId) {
    const db = getDb();
    const result = await db.wishlistItem.deleteMany({
      where: { id: wishlistId, userId },
    });
    return result.count > 0;
  },

  async createVerifiedReview(userId, input) {
    const db = getDb();
    const orderItem = await db.orderItem.findFirst({
      where: {
        id: input.orderItemId,
        order: { userId },
      },
      include: {
        order: { select: { status: true } },
      },
    });
    if (!orderItem) {
      throw new AppError(404, 'NOT_FOUND', 'Order item not found.');
    }

    const eligibleStatuses = new Set(['confirmed', 'partially_fulfilled', 'fulfilled']);
    if (!eligibleStatuses.has(orderItem.order.status) || orderItem.cancelledQty >= orderItem.qty) {
      throw new AppError(
        422,
        'UNPROCESSABLE_ENTITY',
        'Only verified, non-cancelled purchases can be reviewed.',
      );
    }

    const variant = await db.variant.findUnique({
      where: { id: orderItem.variantId },
      select: { productId: true },
    });
    if (!variant) {
      throw new AppError(404, 'NOT_FOUND', 'Product not found.');
    }

    try {
      const created = await db.review.create({
        data: {
          userId,
          productId: variant.productId,
          orderItemId: input.orderItemId,
          rating: input.rating,
          body: input.body,
          status: 'pending',
        },
      });
      return {
        id: created.id,
        productId: created.productId,
        orderItemId: created.orderItemId,
        rating: created.rating,
        body: created.body,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError(409, 'CONFLICT', 'A review has already been submitted for this item.');
      }
      throw error;
    }
  },

  async moderateReview({ reviewId, status, actorId, actorRole }) {
    const db = getDb();
    return db.$transaction(async (tx) => {
      const existing = await tx.review.findUnique({ where: { id: reviewId } });
      if (!existing) {
        return null;
      }

      const updated = await tx.review.update({
        where: { id: reviewId },
        data: { status: status as ReviewStatus },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'review',
          entityId: updated.id,
          action: `review.${status}`,
          actorId,
          actorRole,
          metadata: { productId: updated.productId },
        },
      });

      return {
        id: updated.id,
        productId: updated.productId,
        orderItemId: updated.orderItemId,
        rating: updated.rating,
        body: updated.body,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
      };
    });
  },

  async listApprovedReviews({ productId, cursor, limit }) {
    const db = getDb();
    const rows = await db.review.findMany({
      where: { productId, status: 'approved' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced.at(-1);

    return {
      items: sliced.map((r) => ({
        id: r.id,
        productId: r.productId,
        orderItemId: r.orderItemId,
        rating: r.rating,
        body: r.body,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: hasMore && last ? last.id : null,
    };
  },

  async listReviewsForAdmin({ status, cursor, limit }) {
    const db = getDb();
    const rows = await db.review.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced.at(-1);

    return {
      items: sliced.map((r) => ({
        id: r.id,
        productId: r.productId,
        orderItemId: r.orderItemId,
        rating: r.rating,
        body: r.body,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: hasMore && last ? last.id : null,
    };
  },
};
