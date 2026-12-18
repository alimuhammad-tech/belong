import { z } from 'zod';

export type ShipmentStatusValue =
  'awaiting_stock' | 'ready' | 'packed' | 'dispatched' | 'delivered' | 'cancelled';

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(2).max(300),
  items: z
    .array(
      z.object({
        orderItemId: z.uuid(),
        qty: z.number().int().min(1).max(100),
      }),
    )
    .min(1)
    .max(50)
    .refine(
      (items) => new Set(items.map((i) => i.orderItemId)).size === items.length,
      'Duplicate orderItemId entries are not allowed.',
    ),
});

export const transitionShipmentSchema = z
  .object({
    targetStatus: z.enum(['ready', 'packed', 'dispatched', 'delivered']),
    courier: z.string().trim().min(1).max(100).optional(),
    trackingNumber: z.string().trim().min(1).max(120).optional(),
    reason: z.string().trim().min(2).max(300).optional(),
  })
  .refine(
    (v) => v.targetStatus !== 'dispatched' || (Boolean(v.courier) && Boolean(v.trackingNumber)),
    {
      message: 'courier and trackingNumber are required when dispatching a shipment.',
      path: ['trackingNumber'],
    },
  );

export const adminRefundSchema = z.object({
  orderId: z.uuid(),
  amountPaise: z.number().int().min(1).max(100_000_000),
  reason: z.string().trim().min(2).max(300),
});

export const updateCodRemittanceSchema = z.object({
  collectedAmountPaise: z.number().int().min(0).max(100_000_000),
  remittedAmountPaise: z.number().int().min(0).max(100_000_000).nullable().optional(),
});

export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type TransitionShipmentInput = z.infer<typeof transitionShipmentSchema>;
export type AdminRefundInput = z.infer<typeof adminRefundSchema>;
export type UpdateCodRemittanceInput = z.infer<typeof updateCodRemittanceSchema>;

export interface CancelOrderResultDto {
  orderId: string;
  orderStatus: string;
  refundedAmountPaise: number;
  refundId: string | null;
  couponDisclosure: string | null;
}

export interface AdminRefundDto {
  id: string;
  orderId: string;
  paymentId: string;
  amountPaise: number;
  providerRefundId: string | null;
  status: string;
  reason: string;
}

export interface CodRemittanceDto {
  id: string;
  orderId: string;
  shipmentId: string;
  expectedAmountPaise: number;
  collectedAmountPaise: number | null;
  remittedAmountPaise: number | null;
  status: string;
}
