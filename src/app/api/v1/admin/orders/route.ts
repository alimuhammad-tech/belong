import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { listOrdersForAdmin } from '@/modules/admin';

export const dynamic = 'force-dynamic';

const adminOrdersQuerySchema = z.object({
  status: z
    .enum([
      'pending_payment',
      'confirmed',
      'partially_fulfilled',
      'fulfilled',
      'cancelled',
      'exception',
    ])
    .optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = adminOrdersQuerySchema.safeParse({
      status: url.searchParams.get('status') ?? undefined,
      cursor: url.searchParams.get('cursor') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
    });

    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid admin orders query parameters.');
    }

    const page = await listOrdersForAdmin(parsed.data);
    return NextResponse.json(
      { orders: page.items, nextCursor: page.nextCursor },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
