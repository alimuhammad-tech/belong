import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

const READINESS_TIMEOUT_MS = 3000;

export async function checkDatabaseReadiness(
  queryFn: () => Promise<unknown> = () => getDb().$queryRaw`SELECT 1`,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      queryFn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Database readiness timeout')),
          READINESS_TIMEOUT_MS,
        );
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

/**
 * Bounded database readiness endpoint. Exposes no secrets, PII, or error details.
 */
export async function GET() {
  const ready = await checkDatabaseReadiness();

  return NextResponse.json(
    {
      status: ready ? 'ok' : 'degraded',
      database: ready ? 'connected' : 'unavailable',
      timestamp: new Date().toISOString(),
    },
    {
      status: ready ? 200 : 503,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
