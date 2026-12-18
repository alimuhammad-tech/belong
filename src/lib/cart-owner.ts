import 'server-only';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { CartOwner } from '@/modules/cart';
import { prismaIdentityRepository } from '@/modules/identity/identity.repository';

const GUEST_CART_COOKIE = 'belong_guest_cart';
const uuidSchema = z.uuid();

export interface ResolvedCartOwner {
  owner: CartOwner | null;
  newGuestToken?: string;
  guestTokenToMerge?: string;
}

/**
 * Resolves the cart owner from an authenticated Supabase session or HttpOnly guest cookie.
 */
export async function resolveCartOwner(
  options: { createGuestIfMissing?: boolean } = {},
): Promise<ResolvedCartOwner> {
  const cookieStore = await cookies();
  const rawGuestCookie = cookieStore.get(GUEST_CART_COOKIE)?.value;
  const validGuestToken =
    rawGuestCookie && uuidSchema.safeParse(rawGuestCookie).success ? rawGuestCookie : undefined;

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error) {
        console.warn('[cart-owner] supabase getUser failed:', error.message);
      } else if (user) {
        await prismaIdentityRepository.findOrCreateCustomerProfile(user.id);
        return {
          owner: { kind: 'user', userId: user.id },
          ...(validGuestToken ? { guestTokenToMerge: validGuestToken } : {}),
        };
      }
    } catch (error) {
      console.warn(
        '[cart-owner] unexpected auth lookup error:',
        error instanceof Error ? error.message : 'unknown',
      );
    }
  }

  if (validGuestToken) {
    return { owner: { kind: 'guest', guestToken: validGuestToken } };
  }

  if (!options.createGuestIfMissing) {
    return { owner: null };
  }

  const token = crypto.randomUUID();
  return {
    owner: { kind: 'guest', guestToken: token },
    newGuestToken: token,
  };
}

export function attachGuestCartCookie(response: NextResponse, token?: string): void {
  if (!token) {
    return;
  }
  response.cookies.set(GUEST_CART_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function clearGuestCartCookie(response: NextResponse): void {
  response.cookies.set(GUEST_CART_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}
