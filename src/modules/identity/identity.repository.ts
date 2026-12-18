import 'server-only';
import { getDb } from '@/lib/db';
import type {
  AddressRecord,
  CreateAddressInput,
  CreateAuditLogInput,
  PaginatedAuditLogs,
  UserRole,
} from './identity.types';

export interface IdentityRepository {
  findOrCreateCustomerProfile(userId: string): Promise<{ id: string; role: UserRole }>;
  listAddressesByUser(userId: string): Promise<AddressRecord[]>;
  createAddressForUser(userId: string, input: CreateAddressInput): Promise<AddressRecord>;
  deleteAddressForUser(addressId: string, userId: string): Promise<boolean>;
  createAuditLog(input: CreateAuditLogInput): Promise<void>;
  listRecentAuditLogs(limit: number, cursor?: string): Promise<PaginatedAuditLogs>;
}

export const prismaIdentityRepository: IdentityRepository = {
  async findOrCreateCustomerProfile(userId) {
    const db = getDb();
    return db.profile.upsert({
      where: { id: userId },
      update: {},
      create: { id: userId, role: 'customer' },
      select: { id: true, role: true },
    });
  },

  async listAddressesByUser(userId) {
    const db = getDb();
    return db.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  },

  async createAddressForUser(userId, input) {
    const db = getDb();
    return db.$transaction(async (tx) => {
      if (input.isDefault) {
        // Lock the parent profile row to serialize concurrent default-address updates.
        await tx.$queryRaw`SELECT id FROM "profiles" WHERE id = ${userId}::uuid FOR UPDATE`;
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          recipientName: input.recipientName,
          line1: input.line1,
          line2: input.line2 ?? null,
          city: input.city,
          state: input.state,
          postalCode: input.postalCode,
          countryCode: 'IN',
          isDefault: input.isDefault,
        },
      });
    });
  },

  async deleteAddressForUser(addressId, userId) {
    const db = getDb();
    const result = await db.address.deleteMany({
      where: { id: addressId, userId },
    });
    return result.count > 0;
  },

  async createAuditLog(input) {
    const db = getDb();
    await db.auditLog.create({
      data: {
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        ...(input.metadata ? { metadata: input.metadata } : {}),
      },
    });
  },

  async listRecentAuditLogs(limit, cursor) {
    const db = getDb();
    const rows = await db.auditLog.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        entityType: true,
        entityId: true,
        action: true,
        actorId: true,
        actorRole: true,
        createdAt: true,
      },
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const lastItem = items.at(-1);

    return {
      items,
      nextCursor: hasMore && lastItem ? lastItem.id : null,
    };
  },
};
