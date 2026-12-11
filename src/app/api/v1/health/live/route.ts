import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Minimal process liveness endpoint. Exposes no secrets, PII, or database state.
 */
export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'belong-web',
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
