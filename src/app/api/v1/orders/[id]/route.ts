import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { getOwnOrderById } from '@/modules/orders';

export const dynamic = 'force-dynamic';

const uuidSchema = z.uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid order identifier.');
    }

    const order = await getOwnOrderById(parsedId.data);
    return NextResponse.json({ order }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toErrorResponse(error);
  }
}
