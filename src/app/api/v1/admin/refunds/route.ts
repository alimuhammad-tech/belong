import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameAdminOrigin } from '@/lib/csrf';
import { adminRefundSchema, issueAdminRefund } from '@/modules/orders';

export const dynamic = 'force-dynamic';

const idempotencyKeySchema = z.string().trim().min(8).max(128);

export async function POST(request: Request) {
  try {
    assertSameAdminOrigin(request);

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

    const parsed = adminRefundSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid refund payload.');
    }

    const refund = await issueAdminRefund(parsed.data, parsedKey.data);
    return NextResponse.json({ refund }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toErrorResponse(error);
  }
}
