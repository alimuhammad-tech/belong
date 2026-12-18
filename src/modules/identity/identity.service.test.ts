import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  getDb: vi.fn(),
}));

import { AppError } from '@/lib/api-error';
import type { IdentityRepository } from './identity.repository';
import {
  createOwnAddress,
  deleteOwnAddress,
  listAuditLogsForAdmin,
  requireAdminWithMfa,
  requireAuth,
  requireVerifiedUser,
  type IdentityDependencies,
} from './identity.service';
import type { AddressRecord, AuthSessionInfo, UserRole } from './identity.types';

function createMemoryDeps(
  session: AuthSessionInfo | null,
  roles: Record<string, UserRole> = {},
): IdentityDependencies & { profileUpsertCount: () => number } {
  const addresses: AddressRecord[] = [];
  let upsertCalls = 0;

  const repository: IdentityRepository = {
    async findOrCreateCustomerProfile(userId) {
      upsertCalls += 1;
      return { id: userId, role: roles[userId] ?? 'customer' };
    },
    async listAddressesByUser(userId) {
      return addresses.filter((a) => a.userId === userId);
    },
    async createAddressForUser(userId, input) {
      const record: AddressRecord = {
        id: `addr-${addresses.length + 1}`,
        userId,
        recipientName: input.recipientName,
        line1: input.line1,
        line2: input.line2 ?? null,
        city: input.city,
        state: input.state,
        postalCode: input.postalCode,
        countryCode: 'IN',
        isDefault: input.isDefault,
        createdAt: new Date(),
      };
      addresses.push(record);
      return record;
    },
    async deleteAddressForUser(addressId, userId) {
      const idx = addresses.findIndex((a) => a.id === addressId && a.userId === userId);
      if (idx === -1) {
        return false;
      }
      addresses.splice(idx, 1);
      return true;
    },
    async createAuditLog() {
      // No-op in memory stub
    },
    async listRecentAuditLogs() {
      return { items: [], nextCursor: null };
    },
  };

  return {
    getSessionUser: async () => session,
    repository,
    profileUpsertCount: () => upsertCalls,
  };
}

describe('Identity T01: authentication and email verification', () => {
  it('rejects unauthenticated requests with 401 UNAUTHORIZED', async () => {
    const deps = createMemoryDeps(null);
    await expect(requireAuth(deps)).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    } satisfies Partial<AppError>);
  });

  it('rejects unverified users at requireVerifiedUser without creating a profile row', async () => {
    const deps = createMemoryDeps({
      userId: 'user-unverified',
      emailVerified: false,
      aal: 'aal1',
    });

    await expect(requireVerifiedUser(deps)).rejects.toMatchObject({
      status: 403,
      code: 'EMAIL_UNVERIFIED',
    } satisfies Partial<AppError>);
    expect(deps.profileUpsertCount()).toBe(0);
  });

  it('allows verified users and defaults new profiles to customer', async () => {
    const deps = createMemoryDeps({
      userId: 'user-verified',
      emailVerified: true,
      aal: 'aal1',
    });

    const auth = await requireVerifiedUser(deps);
    expect(auth.userId).toBe('user-verified');
    expect(auth.role).toBe('customer');
  });
});

describe('Identity T02: role, MFA, and resource ownership', () => {
  it('rejects customer accessing admin guard with 403 FORBIDDEN', async () => {
    const deps = createMemoryDeps(
      { userId: 'cust-1', emailVerified: true, aal: 'aal2' },
      { 'cust-1': 'customer' },
    );

    await expect(requireAdminWithMfa(deps)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    } satisfies Partial<AppError>);
  });

  it('rejects admin without aal2 MFA with 403 MFA_REQUIRED', async () => {
    const deps = createMemoryDeps(
      { userId: 'admin-1', emailVerified: true, aal: 'aal1' },
      { 'admin-1': 'admin' },
    );

    await expect(listAuditLogsForAdmin(20, undefined, deps)).rejects.toMatchObject({
      status: 403,
      code: 'MFA_REQUIRED',
    } satisfies Partial<AppError>);
  });

  it('allows admin with aal2 MFA', async () => {
    const deps = createMemoryDeps(
      { userId: 'admin-1', emailVerified: true, aal: 'aal2' },
      { 'admin-1': 'admin' },
    );

    const page = await listAuditLogsForAdmin(20, undefined, deps);
    expect(page).toEqual({ items: [], nextCursor: null });
  });

  it('prevents one customer from deleting another customer address (404 NOT_FOUND)', async () => {
    let activeUserId = 'user-a';
    const deps = createMemoryDeps({
      userId: activeUserId,
      emailVerified: true,
      aal: 'aal1',
    });
    deps.getSessionUser = async () => ({
      userId: activeUserId,
      emailVerified: true,
      aal: 'aal1',
    });

    const created = await createOwnAddress(
      {
        recipientName: 'Asha',
        line1: '12 MG Road',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560001',
        isDefault: true,
      },
      deps,
    );

    activeUserId = 'user-b';
    await expect(deleteOwnAddress(created.id, deps)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    } satisfies Partial<AppError>);
  });
});
