import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { listOutboxJobsForAdmin } from '@/modules/admin';

export const dynamic = 'force-dynamic';

const adminOutboxQuerySchema = z.object({
  status: z.enum(['pending', 'processing', 'succeeded', 'failed']).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = adminOutboxQuerySchema.safeParse({
      status: url.searchParams.get('status') ?? undefined,
      cursor: url.searchParams.get('cursor') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
    });

    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid admin outbox query parameters.');
    }

    const page = await listOutboxJobsForAdmin(parsed.data);
    return NextResponse.json(
      { jobs: page.items, nextCursor: page.nextCursor },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
