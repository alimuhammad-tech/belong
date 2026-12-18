import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameAdminOrigin } from '@/lib/csrf';
import { transitionShipmentForAdmin, transitionShipmentSchema } from '@/modules/orders';

export const dynamic = 'force-dynamic';

const uuidSchema = z.uuid();

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameAdminOrigin(request);

    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid shipment identifier.');
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = transitionShipmentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid shipment transition payload.');
    }

    const shipment = await transitionShipmentForAdmin(parsedId.data, parsed.data);
    return NextResponse.json(
      { shipment },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
