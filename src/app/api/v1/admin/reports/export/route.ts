import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { exportOrdersCsvForAdmin } from '@/modules/admin';

export const dynamic = 'force-dynamic';

const exportQuerySchema = z.object({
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
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = exportQuerySchema.safeParse({
      status: url.searchParams.get('status') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
    });
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid export query parameters.');
    }

    const csv = await exportOrdersCsvForAdmin(parsed.data);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="orders-export.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
