export interface ShippingZoneRecord {
  id: string;
  code: string;
  name: string;
  pinPrefixes: string[];
  isServiceable: boolean;
}

export interface ShippingQuoteResult {
  zoneCode: string;
  zoneName: string;
  feePaise: number;
}
