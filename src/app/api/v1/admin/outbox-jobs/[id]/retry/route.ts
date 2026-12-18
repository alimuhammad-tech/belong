import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameAdminOrigin } from '@/lib/csrf';
import { retryOutboxJobForAdmin } from '@/modules/admin';

export const dynamic = 'force-dynamic';

const idSchema = z.uuid();

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameAdminOrigin(request);
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid outbox job id.');
    }

    const job = await retryOutboxJobForAdmin(parsedId.data);
    return NextResponse.json({ job }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toErrorResponse(error);
  }
}
