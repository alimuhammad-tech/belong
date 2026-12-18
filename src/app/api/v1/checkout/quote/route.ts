import { NextResponse } from 'next/server';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { clearGuestCartCookie, resolveCartOwner } from '@/lib/cart-owner';
import { assertSameOrigin } from '@/lib/csrf';
import { mergeGuestCartIntoUser } from '@/modules/cart';
import { createCheckoutQuote, createQuoteSchema } from '@/modules/checkout';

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

    const parsed = createQuoteSchema.safeParse(rawBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
      throw new AppError(400, 'BAD_REQUEST', 'Invalid checkout quote payload.', fieldErrors);
    }

    const { owner, guestTokenToMerge } = await resolveCartOwner({ createGuestIfMissing: false });
    if (guestTokenToMerge && owner?.kind === 'user') {
      await mergeGuestCartIntoUser(guestTokenToMerge, owner.userId);
    }

    const quote = await createCheckoutQuote(parsed.data);
    const response = NextResponse.json(
      { quote },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
    if (guestTokenToMerge && owner?.kind === 'user') {
      clearGuestCartCookie(response);
    }
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
