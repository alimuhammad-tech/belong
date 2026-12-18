import { z } from 'zod';

export type UserRole = 'customer' | 'admin';

export type AuthenticatorAssuranceLevel = 'aal1' | 'aal2' | null;

export interface AuthSessionInfo {
  userId: string;
  emailVerified: boolean;
  aal: AuthenticatorAssuranceLevel;
}

export interface AuthContext extends AuthSessionInfo {
  role: UserRole;
}

export const createAddressSchema = z.object({
  recipientName: z.string().trim().min(1).max(120),
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Postal code must be a 6-digit PIN'),
  isDefault: z.boolean().optional().default(false),
});

export type CreateAddressInput = z.infer<typeof createAddressSchema>;

export interface AddressRecord {
  id: string;
  userId: string;
  recipientName: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  countryCode: string;
  isDefault: boolean;
  createdAt: Date;
}

export interface AuditLogRecord {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  actorId: string | null;
  actorRole: UserRole | null;
  createdAt: Date;
}

export interface CreateAuditLogInput {
  entityType: string;
  entityId: string;
  action: string;
  actorId?: string | null;
  actorRole?: UserRole | null;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface PaginatedAuditLogs {
  items: AuditLogRecord[];
  nextCursor: string | null;
}
