export {
  addOwnWishlistItem,
  listApprovedProductReviews,
  listOwnWishlist,
  listReviewsForAdmin,
  moderateReviewForAdmin,
  removeOwnWishlistItem,
  submitVerifiedReview,
} from './marketing.service';
export { addWishlistSchema, createReviewSchema, moderateReviewSchema } from './marketing.types';
export type {
  AddWishlistInput,
  CreateReviewInput,
  ModerateReviewInput,
  ReviewDto,
  ReviewStatus,
  WishlistItemDto,
} from './marketing.types';
