import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { listOwnOrders } from '@/modules/orders';

export const dynamic = 'force-dynamic';

const limitSchema = z.coerce.number().int().min(1).max(50);
const cursorSchema = z.uuid();

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawLimit = url.searchParams.get('limit');
    const rawCursor = url.searchParams.get('cursor');

    let limit = 20;
    if (rawLimit !== null) {
      const parsedLimit = limitSchema.safeParse(rawLimit);
      if (!parsedLimit.success) {
        throw new AppError(400, 'BAD_REQUEST', 'Invalid limit parameter.');
      }
      limit = parsedLimit.data;
    }

    let cursor: string | undefined;
    if (rawCursor !== null) {
      const parsedCursor = cursorSchema.safeParse(rawCursor);
      if (!parsedCursor.success) {
        throw new AppError(400, 'BAD_REQUEST', 'Invalid cursor parameter.');
      }
      cursor = parsedCursor.data;
    }

    const page = await listOwnOrders(limit, cursor);
    return NextResponse.json(
      { orders: page.items, nextCursor: page.nextCursor },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
