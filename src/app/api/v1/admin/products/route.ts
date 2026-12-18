import { NextResponse } from 'next/server';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameAdminOrigin } from '@/lib/csrf';
import {
  createAdminProduct,
  createProductSchema,
  listAdminProducts,
  listProductsQuerySchema,
} from '@/modules/catalogue';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = listProductsQuerySchema.safeParse({
      collection: url.searchParams.get('collection') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
      cursor: url.searchParams.get('cursor') ?? undefined,
      limit: url.searchParams.get('limit') ?? undefined,
    });

    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid admin products query parameters.');
    }

    const page = await listAdminProducts(parsed.data);
    return NextResponse.json(
      { products: page.items, nextCursor: page.nextCursor },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameAdminOrigin(request);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = createProductSchema.safeParse(rawBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'body';
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
      throw new AppError(400, 'BAD_REQUEST', 'Invalid product payload.', fieldErrors);
    }

    const product = await createAdminProduct(parsed.data);
    return NextResponse.json(
      { product },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
