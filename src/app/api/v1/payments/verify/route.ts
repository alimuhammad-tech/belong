import { NextResponse } from 'next/server';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameOrigin } from '@/lib/csrf';
import { assertRateLimit, getClientIp } from '@/lib/rate-limit';
import { verifyClientPayment, verifyPaymentSchema } from '@/modules/payments';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    assertRateLimit(`payments:verify:${getClientIp(request)}`, 20, 60_000);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = verifyPaymentSchema.safeParse(rawBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
      throw new AppError(400, 'BAD_REQUEST', 'Invalid payment verification payload.', fieldErrors);
    }

    const result = await verifyClientPayment(parsed.data);
    return NextResponse.json(
      { verification: result },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
