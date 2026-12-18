import { NextResponse } from 'next/server';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameAdminOrigin } from '@/lib/csrf';
import { adjustInventoryForAdmin, adjustInventorySchema } from '@/modules/inventory';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    assertSameAdminOrigin(request);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = adjustInventorySchema.safeParse(rawBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
      throw new AppError(400, 'BAD_REQUEST', 'Invalid inventory adjustment payload.', fieldErrors);
    }

    const inventory = await adjustInventoryForAdmin(parsed.data);
    return NextResponse.json(
      { inventory },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
