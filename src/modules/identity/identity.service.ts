import 'server-only';
import { AppError } from '@/lib/api-error';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { prismaIdentityRepository, type IdentityRepository } from './identity.repository';
import type {
  AuthContext,
  AuthSessionInfo,
  AuthenticatorAssuranceLevel,
  CreateAddressInput,
  CreateAuditLogInput,
  PaginatedAuditLogs,
} from './identity.types';

export interface IdentityDependencies {
  getSessionUser: () => Promise<AuthSessionInfo | null>;
  repository: IdentityRepository;
}

async function getSupabaseSessionUser(): Promise<AuthSessionInfo | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const aal: AuthenticatorAssuranceLevel =
    aalData?.currentLevel === 'aal2' ? 'aal2' : aalData?.currentLevel === 'aal1' ? 'aal1' : null;

  return {
    userId: user.id,
    emailVerified: Boolean(user.email_confirmed_at),
    aal,
  };
}

const defaultDeps: IdentityDependencies = {
  getSessionUser: getSupabaseSessionUser,
  repository: prismaIdentityRepository,
};

async function requireSession(deps: IdentityDependencies): Promise<AuthSessionInfo> {
  const session = await deps.getSessionUser();
  if (!session) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required.');
  }
  return session;
}

/**
 * Verifies an active server-side session and loads the server-managed profile role.
 */
export async function requireAuth(deps: IdentityDependencies = defaultDeps): Promise<AuthContext> {
  const session = await requireSession(deps);
  const profile = await deps.repository.findOrCreateCustomerProfile(session.userId);

  return {
    ...session,
    role: profile.role,
  };
}

/**
 * Enforces an authenticated, email-verified user session before touching profile persistence (S01 / T01).
 */
export async function requireVerifiedUser(
  deps: IdentityDependencies = defaultDeps,
): Promise<AuthContext> {
  const session = await requireSession(deps);
  if (!session.emailVerified) {
    throw new AppError(403, 'EMAIL_UNVERIFIED', 'Email verification is required.');
  }

  const profile = await deps.repository.findOrCreateCustomerProfile(session.userId);
  return {
    ...session,
    role: profile.role,
  };
}

/**
 * Enforces server-verified admin role and aal2 MFA assurance (S02 / T02).
 */
export async function requireAdminWithMfa(
  deps: IdentityDependencies = defaultDeps,
): Promise<AuthContext> {
  const auth = await requireVerifiedUser(deps);
  if (auth.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Administrator access is required.');
  }
  if (auth.aal !== 'aal2') {
    throw new AppError(403, 'MFA_REQUIRED', 'Multi-factor authentication is required.');
  }
  return auth;
}

export async function listOwnAddresses(deps: IdentityDependencies = defaultDeps) {
  const auth = await requireVerifiedUser(deps);
  return deps.repository.listAddressesByUser(auth.userId);
}

export async function createOwnAddress(
  input: CreateAddressInput,
  deps: IdentityDependencies = defaultDeps,
) {
  const auth = await requireVerifiedUser(deps);
  return deps.repository.createAddressForUser(auth.userId, input);
}

export async function deleteOwnAddress(
  addressId: string,
  deps: IdentityDependencies = defaultDeps,
) {
  const auth = await requireVerifiedUser(deps);
  const deleted = await deps.repository.deleteAddressForUser(addressId, auth.userId);
  if (!deleted) {
    throw new AppError(404, 'NOT_FOUND', 'Address not found.');
  }
}

export async function recordAuditLog(
  input: CreateAuditLogInput,
  deps: IdentityDependencies = defaultDeps,
): Promise<void> {
  await deps.repository.createAuditLog(input);
}

export async function listAuditLogsForAdmin(
  limit: number = 50,
  cursor?: string,
  deps: IdentityDependencies = defaultDeps,
): Promise<PaginatedAuditLogs> {
  await requireAdminWithMfa(deps);
  const boundedLimit = Math.min(Math.max(1, Math.trunc(limit)), 100);
  return deps.repository.listRecentAuditLogs(boundedLimit, cursor);
}
