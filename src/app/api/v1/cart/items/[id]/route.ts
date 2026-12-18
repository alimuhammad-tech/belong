import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { resolveCartOwner } from '@/lib/cart-owner';
import { assertSameOrigin } from '@/lib/csrf';
import { deleteCartItem, updateCartItemQty, updateCartItemSchema } from '@/modules/cart';

export const dynamic = 'force-dynamic';

const uuidSchema = z.uuid();

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);

    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid cart item identifier.');
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = updateCartItemSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid cart item quantity.');
    }

    const { owner } = await resolveCartOwner({ createGuestIfMissing: false });
    if (!owner) {
      throw new AppError(404, 'NOT_FOUND', 'Cart item not found.');
    }

    const cart = await updateCartItemQty(owner, parsedId.data, parsed.data.qty);
    return NextResponse.json({ cart }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);

    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid cart item identifier.');
    }

    const { owner } = await resolveCartOwner({ createGuestIfMissing: false });
    if (!owner) {
      throw new AppError(404, 'NOT_FOUND', 'Cart item not found.');
    }

    const cart = await deleteCartItem(owner, parsedId.data);
    return NextResponse.json({ cart }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toErrorResponse(error);
  }
}
