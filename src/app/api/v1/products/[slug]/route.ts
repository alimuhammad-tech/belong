import { NextResponse } from 'next/server';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { getPublicProductBySlug } from '@/modules/catalogue';
import { slugSchema } from '@/modules/catalogue/catalogue.types';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const parsedSlug = slugSchema.safeParse(slug);
    if (!parsedSlug.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid product slug.');
    }

    const product = await getPublicProductBySlug(parsedSlug.data);
    return NextResponse.json(
      { product },
      {
        status: 200,
        headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
      },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
