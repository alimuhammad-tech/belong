export {
  adjustInventoryForAdmin,
  allocateStockForOrder,
  createPreorderBatchForAdmin,
  expireStaleReservations,
  releaseStockReservation,
  reserveStockForCheckout,
} from './inventory.service';
export {
  adjustInventorySchema,
  createPreorderBatchSchema,
  reserveItemSchema,
  reserveItemsRequestSchema,
} from './inventory.types';
export type {
  AdjustInventoryInput,
  CreatePreorderBatchInput,
  InventoryDto,
  PreorderBatchDto,
  ReservationDto,
  ReservationState,
  ReserveItemInput,
  ReserveItemsRequest,
} from './inventory.types';
