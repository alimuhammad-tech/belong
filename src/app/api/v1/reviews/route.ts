import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameOrigin } from '@/lib/csrf';
import {
  createReviewSchema,
  listApprovedProductReviews,
  submitVerifiedReview,
} from '@/modules/marketing';

export const dynamic = 'force-dynamic';

const listReviewsQuerySchema = z.object({
  productId: z.uuid(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = listReviewsQuerySchema.safeParse({
      productId: url.searchParams.get('productId') ?? undefined,
      cursor: url.searchParams.get('cursor') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
    });
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid reviews query parameters.');
    }

    const page = await listApprovedProductReviews(parsed.data);
    return NextResponse.json(
      { reviews: page.items, nextCursor: page.nextCursor },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = createReviewSchema.safeParse(rawBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
      throw new AppError(400, 'BAD_REQUEST', 'Invalid review payload.', fieldErrors);
    }

    const review = await submitVerifiedReview(parsed.data);
    return NextResponse.json({ review }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toErrorResponse(error);
  }
}
