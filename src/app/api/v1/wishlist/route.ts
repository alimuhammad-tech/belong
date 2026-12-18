import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameOrigin } from '@/lib/csrf';
import { addOwnWishlistItem, addWishlistSchema, listOwnWishlist } from '@/modules/marketing';

export const dynamic = 'force-dynamic';

const listWishlistQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = listWishlistQuerySchema.safeParse({
      cursor: url.searchParams.get('cursor') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
    });
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid wishlist query parameters.');
    }

    const page = await listOwnWishlist(parsed.data);
    return NextResponse.json(
      { items: page.items, nextCursor: page.nextCursor },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = addWishlistSchema.safeParse(rawBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
      throw new AppError(400, 'BAD_REQUEST', 'Invalid wishlist payload.', fieldErrors);
    }

    const item = await addOwnWishlistItem(parsed.data.variantId);
    return NextResponse.json({ item }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toErrorResponse(error);
  }
}
