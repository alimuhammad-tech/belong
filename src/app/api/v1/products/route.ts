import { NextResponse } from 'next/server';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { listProductsQuerySchema, listPublicProducts } from '@/modules/catalogue';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = listProductsQuerySchema.safeParse({
      collection: url.searchParams.get('collection') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      cursor: url.searchParams.get('cursor') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
    });

    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid catalogue query parameters.');
    }

    const page = await listPublicProducts(parsed.data);
    return NextResponse.json(
      { products: page.items, nextCursor: page.nextCursor },
      {
        status: 200,
        headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
      },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
