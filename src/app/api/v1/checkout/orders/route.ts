import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameOrigin } from '@/lib/csrf';
import { assertRateLimit, getClientIp } from '@/lib/rate-limit';
import { createCheckoutOrder, createOrderSchema } from '@/modules/orders';

export const dynamic = 'force-dynamic';

const idempotencyKeySchema = z.string().trim().min(8).max(128);

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    assertRateLimit(`checkout:orders:${getClientIp(request)}`, 10, 60_000);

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

    const parsed = createOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
      throw new AppError(400, 'BAD_REQUEST', 'Invalid checkout order payload.', fieldErrors);
    }

    const order = await createCheckoutOrder(parsed.data, parsedKey.data);
    return NextResponse.json({ order }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toErrorResponse(error);
  }
}
