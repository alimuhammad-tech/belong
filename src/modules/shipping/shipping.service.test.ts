import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { matchShippingZoneForPin, resolveShippingRateForPin } from './shipping.service';
import {
  COD_MAX_ORDER_PAISE,
  COD_MIN_ORDER_PAISE,
  METRO_SHIPPING_FEE_PAISE,
  PAN_INDIA_SHIPPING_FEE_PAISE,
  type ShippingZoneWithActiveRate,
} from './shipping.types';

const STARTER_ZONES: ShippingZoneWithActiveRate[] = [
  {
    code: 'METRO',
    name: 'Metro India',
    pinPrefixes: [
      '110',
      '122',
      '201',
      '302',
      '380',
      '400',
      '401',
      '411',
      '500',
      '560',
      '600',
      '700',
    ],
    isServiceable: true,
    activeFeePaise: METRO_SHIPPING_FEE_PAISE,
  },
  {
    code: 'PAN-INDIA',
    name: 'Pan-India (Rest of India)',
    pinPrefixes: ['1', '2', '3', '4', '5', '6', '7', '8'],
    isServiceable: true,
    activeFeePaise: PAN_INDIA_SHIPPING_FEE_PAISE,
  },
];

describe('shipping.service (B05 / B06)', () => {
  it('resolves major metro PIN codes to ₹49 (4900 paise)', () => {
    for (const pin of ['110001', '400001', '500001', '560001', '600001', '700001']) {
      expect(matchShippingZoneForPin(STARTER_ZONES, pin)).toEqual({
        zoneCode: 'METRO',
        zoneName: 'Metro India',
        feePaise: 4900,
      });
    }
  });

  it('resolves serviceable non-metro PIN codes to Pan-India ₹99 (9900 paise)', () => {
    for (const pin of ['492001', '682001', '751001', '226001']) {
      expect(matchShippingZoneForPin(STARTER_ZONES, pin)).toEqual({
        zoneCode: 'PAN-INDIA',
        zoneName: 'Pan-India (Rest of India)',
        feePaise: 9900,
      });
    }
  });

  it('lets unserviceable overrides win for longer or equal-length matching prefixes', async () => {
    const zonesWithOverride: ShippingZoneWithActiveRate[] = [
      ...STARTER_ZONES,
      {
        code: 'BLOCKED-LONG',
        name: 'Unserviceable Sub-zone',
        pinPrefixes: ['560099'],
        isServiceable: false,
        activeFeePaise: null,
      },
      {
        code: 'BLOCKED-EQUAL',
        name: 'Equal-length Override',
        pinPrefixes: ['400'],
        isServiceable: false,
        activeFeePaise: null,
      },
    ];

    expect(matchShippingZoneForPin(zonesWithOverride, '560099')).toBeNull();
    expect(matchShippingZoneForPin(zonesWithOverride, '400001')).toBeNull();
    expect(matchShippingZoneForPin(zonesWithOverride, '560001')?.feePaise).toBe(4900);
    expect(matchShippingZoneForPin(zonesWithOverride, '900001')).toBeNull();

    await expect(
      resolveShippingRateForPin('560099', {
        repository: {
          findActiveRateForPin: vi.fn().mockResolvedValue(null),
        },
      }),
    ).rejects.toMatchObject({ status: 422, code: 'UNPROCESSABLE_ENTITY' });
  });

  it('validates 6-digit PIN format and exposes B06 COD threshold constants', async () => {
    await expect(
      resolveShippingRateForPin('5600', {
        repository: { findActiveRateForPin: vi.fn() },
      }),
    ).rejects.toMatchObject({ status: 422, code: 'UNPROCESSABLE_ENTITY' });

    expect(COD_MIN_ORDER_PAISE).toBe(49_900);
    expect(COD_MAX_ORDER_PAISE).toBe(500_000);
  });
});
