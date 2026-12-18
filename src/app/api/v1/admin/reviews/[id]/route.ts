import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameAdminOrigin } from '@/lib/csrf';
import { moderateReviewForAdmin, moderateReviewSchema } from '@/modules/marketing';

export const dynamic = 'force-dynamic';

const idSchema = z.uuid();

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameAdminOrigin(request);
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid review id.');
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = moderateReviewSchema.safeParse(rawBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
      throw new AppError(400, 'BAD_REQUEST', 'Invalid review moderation payload.', fieldErrors);
    }

    const review = await moderateReviewForAdmin(parsedId.data, parsed.data.status);
    return NextResponse.json({ review }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toErrorResponse(error);
  }
}
