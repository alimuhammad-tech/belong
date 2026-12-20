export const METRO_SHIPPING_FEE_PAISE = 4_900;
export const PAN_INDIA_SHIPPING_FEE_PAISE = 9_900;
export const COD_MIN_ORDER_PAISE = 49_900;
export const COD_MAX_ORDER_PAISE = 500_000;

export interface ShippingZoneRecord {
  id: string;
  code: string;
  name: string;
  pinPrefixes: string[];
  isServiceable: boolean;
}

export interface ShippingZoneWithActiveRate {
  code: string;
  name: string;
  pinPrefixes: string[];
  isServiceable: boolean;
  activeFeePaise: number | null;
}

export interface ShippingQuoteResult {
  zoneCode: string;
  zoneName: string;
  feePaise: number;
}
