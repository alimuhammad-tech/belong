import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { AppError } from '@/lib/api-error';
import {
  addOwnWishlistItem,
  listOwnWishlist,
  moderateReviewForAdmin,
  removeOwnWishlistItem,
  submitVerifiedReview,
} from './marketing.service';
import type { MarketingRepository } from './marketing.repository';
import type { IdentityDependencies } from '@/modules/identity/identity.service';

const verifiedCustomerDeps: IdentityDependencies = {
  getSessionUser: vi.fn().mockResolvedValue({
    userId: 'cust-1',
    email: 'customer@example.com',
    emailVerified: true,
    aal: 'aal1',
  }),
  repository: {
    findOrCreateCustomerProfile: vi.fn().mockResolvedValue({ id: 'cust-1', role: 'customer' }),
    listAddressesByUser: vi.fn(),
    createAddressForUser: vi.fn(),
    deleteAddressForUser: vi.fn(),
    createAuditLog: vi.fn(),
    listRecentAuditLogs: vi.fn(),
  },
};

const adminMfaDeps: IdentityDependencies = {
  getSessionUser: vi.fn().mockResolvedValue({
    userId: 'admin-1',
    email: 'admin@example.com',
    emailVerified: true,
    aal: 'aal2',
  }),
  repository: {
    findOrCreateCustomerProfile: vi.fn().mockResolvedValue({ id: 'admin-1', role: 'admin' }),
    listAddressesByUser: vi.fn(),
    createAddressForUser: vi.fn(),
    deleteAddressForUser: vi.fn(),
    createAuditLog: vi.fn(),
    listRecentAuditLogs: vi.fn(),
  },
};

describe('marketing.service (T14)', () => {
  it('lists, adds, and removes own wishlist items and rejects missing ownership', async () => {
    const repo: MarketingRepository = {
      listWishlist: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'wish-1',
            variantId: 'var-1',
            sku: 'CT-BLK',
            productSlug: 'canvas-tote',
            productTitle: 'Canvas Tote',
            variantTitle: 'Black',
            pricePaise: 149900,
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        nextCursor: null,
      }),
      addWishlistItem: vi.fn().mockResolvedValue({
        id: 'wish-1',
        variantId: 'var-1',
        sku: 'CT-BLK',
        productSlug: 'canvas-tote',
        productTitle: 'Canvas Tote',
        variantTitle: 'Black',
        pricePaise: 149900,
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
      deleteWishlistItem: vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false),
      createVerifiedReview: vi.fn(),
      listApprovedReviews: vi.fn(),
      listReviewsForAdmin: vi.fn(),
      moderateReview: vi.fn(),
    };

    const page = await listOwnWishlist(
      {},
      { repository: repo, identityDeps: verifiedCustomerDeps },
    );
    expect(page.items).toHaveLength(1);
    expect(repo.listWishlist).toHaveBeenCalledWith('cust-1', { cursor: undefined, limit: 20 });

    const added = await addOwnWishlistItem('var-1', {
      repository: repo,
      identityDeps: verifiedCustomerDeps,
    });
    expect(added.variantId).toBe('var-1');
    expect(repo.addWishlistItem).toHaveBeenCalledWith('cust-1', 'var-1');

    await removeOwnWishlistItem('wish-1', {
      repository: repo,
      identityDeps: verifiedCustomerDeps,
    });
    await expect(
      removeOwnWishlistItem('wish-other', {
        repository: repo,
        identityDeps: verifiedCustomerDeps,
      }),
    ).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('submits verified review and requires admin MFA for moderation', async () => {
    const repo: MarketingRepository = {
      listWishlist: vi.fn(),
      addWishlistItem: vi.fn(),
      deleteWishlistItem: vi.fn(),
      createVerifiedReview: vi.fn().mockResolvedValue({
        id: 'rev-1',
        productId: 'prod-1',
        orderItemId: 'oi-1',
        rating: 5,
        body: 'Sturdy stitching.',
        status: 'pending',
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
      listApprovedReviews: vi.fn(),
      listReviewsForAdmin: vi.fn(),
      moderateReview: vi.fn().mockResolvedValue({
        id: 'rev-1',
        productId: 'prod-1',
        orderItemId: 'oi-1',
        rating: 5,
        body: 'Sturdy stitching.',
        status: 'approved',
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
    };

    const created = await submitVerifiedReview(
      { orderItemId: 'oi-1', rating: 5, body: 'Sturdy stitching.' },
      { repository: repo, identityDeps: verifiedCustomerDeps },
    );
    expect(created.status).toBe('pending');
    expect(repo.createVerifiedReview).toHaveBeenCalledWith('cust-1', {
      orderItemId: 'oi-1',
      rating: 5,
      body: 'Sturdy stitching.',
    });

    await expect(
      moderateReviewForAdmin('rev-1', 'approved', {
        repository: repo,
        identityDeps: verifiedCustomerDeps,
      }),
    ).rejects.toBeInstanceOf(AppError);

    const moderated = await moderateReviewForAdmin('rev-1', 'approved', {
      repository: repo,
      identityDeps: adminMfaDeps,
    });
    expect(moderated.status).toBe('approved');
    expect(repo.moderateReview).toHaveBeenCalledWith({
      reviewId: 'rev-1',
      status: 'approved',
      actorId: 'admin-1',
      actorRole: 'admin',
    });
  });
});
