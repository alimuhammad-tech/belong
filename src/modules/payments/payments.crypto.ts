import crypto from 'node:crypto';

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex.toLowerCase(), 'utf8');
  const bBuf = Buffer.from(bHex.toLowerCase(), 'utf8');
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Verifies Razorpay checkout signature: HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id).
 */
export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  secret: string;
}): boolean {
  const expected = crypto
    .createHmac('sha256', params.secret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex');

  return timingSafeHexEqual(expected, params.razorpaySignature);
}

/**
 * Verifies Razorpay webhook X-Razorpay-Signature against the raw request body.
 */
export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): boolean {
  const expected = crypto
    .createHmac('sha256', params.webhookSecret)
    .update(params.rawBody, 'utf8')
    .digest('hex');

  return timingSafeHexEqual(expected, params.signature);
}
