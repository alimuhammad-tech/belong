import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppError, toErrorResponse } from '@/lib/api-error';
import { getServerEnv } from '@/lib/env';
import { processOutboxJobs } from '@/modules/notifications';

export const dynamic = 'force-dynamic';

const runBodySchema = z
  .object({
    limit: z.number().int().min(1).max(50).optional(),
  })
  .optional();

function timingSafeEquals(left: string, right: string): boolean {
  const leftHash = crypto.createHash('sha256').update(left).digest();
  const rightHash = crypto.createHash('sha256').update(right).digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

export async function POST(request: Request) {
  try {
    const env = getServerEnv();
    const secret = env.OUTBOX_RUNNER_SECRET;
    if (!secret) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Outbox runner secret is not configured.');
    }

    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing outbox runner authorization.');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!timingSafeEquals(token, secret)) {
      throw new AppError(403, 'FORBIDDEN', 'Invalid outbox runner credentials.');
    }

    let limit: number | undefined;
    const contentLength = request.headers.get('content-length');
    if (contentLength !== '0') {
      const text = await request.text();
      if (text.trim().length > 0) {
        let rawBody: unknown;
        try {
          rawBody = JSON.parse(text);
        } catch {
          throw new AppError(400, 'BAD_REQUEST', 'Malformed JSON request body.');
        }
        const parsed = runBodySchema.safeParse(rawBody);
        if (!parsed.success) {
          throw new AppError(400, 'BAD_REQUEST', 'Invalid outbox run payload.');
        }
        limit = parsed.data?.limit;
      }
    }

    const result = await processOutboxJobs({ limit });
    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
