import { NextResponse } from 'next/server';
import { toErrorResponse } from '@/lib/api-error';
import { getReportSummaryForAdmin } from '@/modules/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const summary = await getReportSummaryForAdmin();
    return NextResponse.json(
      { summary },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
