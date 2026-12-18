import { z } from 'zod';

export type ReservationState = 'active' | 'allocated' | 'released' | 'expired';

export const adjustInventorySchema = z.object({
  variantId: z.uuid(),
  delta: z
    .number()
    .int()
    .min(-100_000)
    .max(100_000)
    .refine((n) => n !== 0, 'Delta must be non-zero'),
  reason: z.string().trim().min(2).max(200),
  key: z.string().trim().min(4).max(128),
  reference: z.string().trim().max(128).optional(),
});

export const createPreorderBatchSchema = z.object({
  variantId: z.uuid(),
  capacity: z.number().int().min(1).max(100_000),
  dispatchDate: z.iso
    .datetime()
    .refine((d) => new Date(d).getTime() > Date.now(), 'dispatchDate must be in the future'),
});

export const reserveItemSchema = z.object({
  variantId: z.uuid(),
  batchId: z.uuid().nullable().optional().default(null),
  qty: z.number().int().min(1).max(100),
});

export const reserveItemsRequestSchema = z
  .object({
    referenceId: z.uuid(),
    idempotencyKey: z.string().trim().min(4).max(128),
    expiresAt: z.iso.datetime(),
    items: z.array(reserveItemSchema).min(1).max(50),
  })
  .refine(
    (req) => {
      const seen = new Set<string>();
      for (const item of req.items) {
        const key = `${item.variantId}:${item.batchId ?? ''}`;
        if (seen.has(key)) return false;
        seen.add(key);
      }
      return true;
    },
    { message: 'Duplicate variantId/batchId items are not allowed in a single reservation.' },
  );

export type AdjustInventoryInput = z.infer<typeof adjustInventorySchema>;
export type CreatePreorderBatchInput = z.infer<typeof createPreorderBatchSchema>;
export type ReserveItemInput = z.infer<typeof reserveItemSchema>;
export type ReserveItemsRequest = z.infer<typeof reserveItemsRequestSchema>;

export interface InventoryDto {
  variantId: string;
  onHand: number;
  reserved: number;
  allocated: number;
  available: number;
  updatedAt: string;
}

export interface PreorderBatchDto {
  id: string;
  variantId: string;
  capacity: number;
  reserved: number;
  allocated: number;
  available: number;
  dispatchDate: string;
  isActive: boolean;
}

export interface ReservationDto {
  id: string;
  referenceId: string;
  variantId: string;
  batchId: string | null;
  qty: number;
  expiresAt: string;
  state: ReservationState;
  idempotencyKey: string;
}
