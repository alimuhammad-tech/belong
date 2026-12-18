import { z } from 'zod';

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export const addWishlistSchema = z.object({
  variantId: z.uuid(),
});

export const createReviewSchema = z.object({
  orderItemId: z.uuid(),
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().min(5).max(2000),
});

export const moderateReviewSchema = z.object({
  status: z.enum(['approved', 'rejected']),
});

export type AddWishlistInput = z.infer<typeof addWishlistSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;

export interface WishlistItemDto {
  id: string;
  variantId: string;
  sku: string;
  productSlug: string;
  productTitle: string;
  variantTitle: string;
  pricePaise: number;
  createdAt: string;
}

export interface ReviewDto {
  id: string;
  productId: string;
  orderItemId: string;
  rating: number;
  body: string;
  status: ReviewStatus;
  createdAt: string;
}
