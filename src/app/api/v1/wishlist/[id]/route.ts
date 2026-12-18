import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameOrigin } from '@/lib/csrf';
import { removeOwnWishlistItem } from '@/modules/marketing';

export const dynamic = 'force-dynamic';

const idSchema = z.uuid();

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid wishlist item id.');
    }

    await removeOwnWishlistItem(parsedId.data);
    return NextResponse.json(
      { deleted: true, id: parsedId.data },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
