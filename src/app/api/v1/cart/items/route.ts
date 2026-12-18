import { NextResponse } from 'next/server';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { attachGuestCartCookie, clearGuestCartCookie, resolveCartOwner } from '@/lib/cart-owner';
import { assertSameOrigin } from '@/lib/csrf';
import { addCartItem, addCartItemSchema, mergeGuestCartIntoUser } from '@/modules/cart';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = addCartItemSchema.safeParse(rawBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
      throw new AppError(400, 'BAD_REQUEST', 'Invalid cart item payload.', fieldErrors);
    }

    const { owner, newGuestToken, guestTokenToMerge } = await resolveCartOwner({
      createGuestIfMissing: true,
    });
    if (!owner) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Unable to resolve cart owner.');
    }

    if (guestTokenToMerge && owner.kind === 'user') {
      await mergeGuestCartIntoUser(guestTokenToMerge, owner.userId);
    }

    const cart = await addCartItem(owner, parsed.data);
    const response = NextResponse.json(
      { cart },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
    attachGuestCartCookie(response, newGuestToken);
    if (guestTokenToMerge && owner.kind === 'user') {
      clearGuestCartCookie(response);
    }
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
