import 'server-only';
import { AppError } from '@/lib/api-error';
import { getServerEnv } from '@/lib/env';

export interface RazorpayOrderResult {
  providerOrderId: string;
}

export interface RazorpayPaymentDetails {
  id: string;
  orderId: string;
  amountPaise: number;
  currency: string;
  status: string;
}

export interface RazorpayRefundResult {
  providerRefundId: string;
  status: string;
}

export interface RazorpayClient {
  createOrder(params: {
    amountPaise: number;
    currency: 'INR';
    receipt: string;
  }): Promise<RazorpayOrderResult>;
  fetchPayment(paymentId: string): Promise<RazorpayPaymentDetails>;
  createRefund(params: {
    providerPaymentId: string;
    amountPaise: number;
    receipt: string;
  }): Promise<RazorpayRefundResult>;
}

function getAuthHeader(): string {
  const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = getServerEnv();
  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Razorpay credentials are not configured.');
  }
  return `Basic ${Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64')}`;
}

export const razorpayRestClient: RazorpayClient = {
  async createOrder({ amountPaise, currency, receipt }) {
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: getAuthHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount: amountPaise, currency, receipt }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Unable to initiate payment with provider.');
    }

    const data = (await response.json()) as { id?: string };
    if (!data.id) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Invalid response from payment provider.');
    }

    return { providerOrderId: data.id };
  },

  async fetchPayment(paymentId) {
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: getAuthHeader(),
        },
        signal: AbortSignal.timeout(10_000),
      },
    );

    if (!response.ok) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Unable to verify payment with provider.');
    }

    const data = (await response.json()) as {
      id?: string;
      order_id?: string;
      amount?: number;
      currency?: string;
      status?: string;
    };

    if (
      !data.id ||
      !data.order_id ||
      typeof data.amount !== 'number' ||
      !data.currency ||
      !data.status
    ) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Invalid payment payload from provider.');
    }

    return {
      id: data.id,
      orderId: data.order_id,
      amountPaise: data.amount,
      currency: data.currency,
      status: data.status,
    };
  },

  async createRefund({ providerPaymentId, amountPaise, receipt }) {
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(providerPaymentId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: getAuthHeader(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amount: amountPaise, receipt }),
        signal: AbortSignal.timeout(10_000),
      },
    );

    if (!response.ok) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Unable to process refund with provider.');
    }

    const data = (await response.json()) as { id?: string; status?: string };
    if (!data.id) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Invalid refund response from provider.');
    }

    return { providerRefundId: data.id, status: data.status ?? 'processed' };
  },
};
