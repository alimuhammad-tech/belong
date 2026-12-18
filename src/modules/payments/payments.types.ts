import { z } from 'zod';

export const verifyPaymentSchema = z.object({
  orderId: z.uuid(),
  razorpayOrderId: z.string().trim().min(4).max(128),
  razorpayPaymentId: z.string().trim().min(4).max(128),
  razorpaySignature: z.string().trim().min(16).max(256),
});

export const razorpayWebhookPayloadSchema = z.object({
  event: z.string().trim().min(1),
  payload: z.object({
    payment: z
      .object({
        entity: z.object({
          id: z.string().trim().min(1),
          order_id: z.string().trim().min(1),
          amount: z.number().int().min(0),
          currency: z.string().trim().min(3).max(3),
          status: z.string().trim().min(1),
        }),
      })
      .optional(),
  }),
});

export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type RazorpayWebhookPayload = z.infer<typeof razorpayWebhookPayloadSchema>;

export interface PaymentVerificationResult {
  orderId: string;
  orderStatus: string;
  paymentStatus: 'captured' | 'already_captured' | 'exception';
}
