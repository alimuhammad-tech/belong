export {
  matchShippingZoneForPin,
  prismaShippingRepository,
  resolveShippingRateForPin,
  type ShippingDependencies,
  type ShippingRepository,
} from './shipping.service';
export {
  COD_MAX_ORDER_PAISE,
  COD_MIN_ORDER_PAISE,
  METRO_SHIPPING_FEE_PAISE,
  PAN_INDIA_SHIPPING_FEE_PAISE,
  type ShippingQuoteResult,
  type ShippingZoneRecord,
  type ShippingZoneWithActiveRate,
} from './shipping.types';
