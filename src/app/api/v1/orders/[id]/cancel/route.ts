import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameOrigin } from '@/lib/csrf';
import { assertRateLimit, getClientIp } from '@/lib/rate-limit';
import { cancelOrderSchema, cancelOwnOrder } from '@/modules/orders';

export const dynamic = 'force-dynamic';

const uuidSchema = z.uuid();
const idempotencyKeySchema = z.string().trim().min(8).max(128);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    assertRateLimit(`orders:cancel:${getClientIp(request)}`, 10, 60_000);

    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid order identifier.');
    }

    const rawKey = request.headers.get('idempotency-key');
    const parsedKey = idempotencyKeySchema.safeParse(rawKey);
    if (!parsedKey.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Valid Idempotency-Key header is required.');
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = cancelOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid cancellation payload.');
    }

    const result = await cancelOwnOrder(parsedId.data, parsed.data, parsedKey.data);
    return NextResponse.json(
      { cancellation: result },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
