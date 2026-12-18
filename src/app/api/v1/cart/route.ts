import { NextResponse } from 'next/server';
import { toErrorResponse } from '@/lib/api-error';
import { clearGuestCartCookie, resolveCartOwner } from '@/lib/cart-owner';
import { getCart, mergeGuestCartIntoUser } from '@/modules/cart';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { owner, guestTokenToMerge } = await resolveCartOwner({ createGuestIfMissing: false });
    if (!owner) {
      return NextResponse.json(
        { cart: { id: '', items: [], estimatedSubtotalPaise: 0 } },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (guestTokenToMerge && owner.kind === 'user') {
      await mergeGuestCartIntoUser(guestTokenToMerge, owner.userId);
    }

    const cart = await getCart(owner);
    const response = NextResponse.json(
      { cart },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
    if (guestTokenToMerge && owner.kind === 'user') {
      clearGuestCartCookie(response);
    }
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
