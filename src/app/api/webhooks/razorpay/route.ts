import { NextResponse } from 'next/server';
import { toErrorResponse } from '@/lib/api-error';
import { processRazorpayWebhook } from '@/modules/payments';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature');
    const eventIdHeader = request.headers.get('x-razorpay-event-id');

    const result = await processRazorpayWebhook({ rawBody, signature, eventIdHeader });
    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
