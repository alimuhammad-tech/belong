import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { assertSameAdminOrigin } from '@/lib/csrf';
import { getServerEnv } from '@/lib/env';
import { createR2PresignedPutUrl } from '@/lib/r2-presign';
import { requireAdminWithMfa } from '@/modules/identity';

export const dynamic = 'force-dynamic';

const MIME_EXTENSIONS: Record<
  string,
  { ext: string; maxBytes: number; mediaType: 'image' | 'video' }
> = {
  'image/webp': { ext: 'webp', maxBytes: 10 * 1024 * 1024, mediaType: 'image' },
  'image/avif': { ext: 'avif', maxBytes: 10 * 1024 * 1024, mediaType: 'image' },
  'image/jpeg': { ext: 'jpg', maxBytes: 10 * 1024 * 1024, mediaType: 'image' },
  'image/png': { ext: 'png', maxBytes: 10 * 1024 * 1024, mediaType: 'image' },
  'video/mp4': { ext: 'mp4', maxBytes: 50 * 1024 * 1024, mediaType: 'video' },
};

const presignSchema = z.object({
  contentType: z.enum(['image/webp', 'image/avif', 'image/jpeg', 'image/png', 'video/mp4']),
  sizeBytes: z
    .number()
    .int()
    .min(1)
    .max(50 * 1024 * 1024),
  scope: z.enum(['products', 'collections', 'brand']).default('products'),
});

export async function POST(request: Request) {
  try {
    assertSameAdminOrigin(request);
    await requireAdminWithMfa();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
    }

    const parsed = presignSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid media upload request.');
    }

    const rule = MIME_EXTENSIONS[parsed.data.contentType]!;
    if (parsed.data.sizeBytes > rule.maxBytes) {
      throw new AppError(
        422,
        'UNPROCESSABLE_ENTITY',
        `File exceeds maximum size (${Math.round(rule.maxBytes / (1024 * 1024))} MB) for ${parsed.data.contentType}.`,
      );
    }

    const env = getServerEnv();
    if (
      !env.R2_ACCOUNT_ID ||
      !env.R2_ACCESS_KEY_ID ||
      !env.R2_SECRET_ACCESS_KEY ||
      !env.R2_BUCKET_NAME
    ) {
      throw new AppError(
        503,
        'SERVICE_UNAVAILABLE',
        'Cloudflare R2 storage environment variables are not configured yet.',
      );
    }

    const objectKey = `${parsed.data.scope}/${crypto.randomUUID()}.${rule.ext}`;
    const expiresInSeconds = 300;
    const uploadUrl = createR2PresignedPutUrl({
      accountId: env.R2_ACCOUNT_ID,
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      bucketName: env.R2_BUCKET_NAME,
      objectKey,
      contentType: parsed.data.contentType,
      expiresInSeconds,
    });

    const publicUrl = env.R2_PUBLIC_BASE_URL
      ? `${env.R2_PUBLIC_BASE_URL.replace(/\/+$/, '')}/${objectKey}`
      : null;

    return NextResponse.json(
      { uploadUrl, objectKey, publicUrl, mediaType: rule.mediaType, expiresInSeconds },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
