import 'server-only';
import { AppError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import type { ShippingQuoteResult, ShippingZoneWithActiveRate } from './shipping.types';

/**
 * Resolves the best shipping zone using longest-prefix PIN matching.
 * When two zones share the same matching prefix length, an unserviceable override wins.
 */
export function matchShippingZoneForPin(
  zones: ShippingZoneWithActiveRate[],
  postalCode: string,
): ShippingQuoteResult | null {
  let bestMatch: { prefixLen: number; serviceable: boolean; result: ShippingQuoteResult | null } = {
    prefixLen: -1,
    serviceable: false,
    result: null,
  };

  for (const zone of zones) {
    for (const prefix of zone.pinPrefixes) {
      if (!postalCode.startsWith(prefix)) {
        continue;
      }
      const isLonger = prefix.length > bestMatch.prefixLen;
      const isEqualUnserviceableOverride =
        prefix.length === bestMatch.prefixLen && !zone.isServiceable;

      if (isLonger || isEqualUnserviceableOverride) {
        bestMatch = {
          prefixLen: prefix.length,
          serviceable: zone.isServiceable,
          result:
            zone.isServiceable && zone.activeFeePaise !== null
              ? { zoneCode: zone.code, zoneName: zone.name, feePaise: zone.activeFeePaise }
              : null,
        };
      }
    }
  }

  if (!bestMatch.serviceable || !bestMatch.result) {
    return null;
  }
  return bestMatch.result;
}

export interface ShippingRepository {
  findActiveRateForPin(postalCode: string, now?: Date): Promise<ShippingQuoteResult | null>;
}

export const prismaShippingRepository: ShippingRepository = {
  async findActiveRateForPin(postalCode, now = new Date()) {
    const db = getDb();
    const zones = await db.shippingZone.findMany({
      orderBy: { code: 'asc' },
      include: {
        rates: {
          where: {
            isActive: true,
            effectiveFrom: { lte: now },
            OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }],
          },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
      },
    });

    const normalized: ShippingZoneWithActiveRate[] = zones.map((zone) => ({
      code: zone.code,
      name: zone.name,
      pinPrefixes: zone.pinPrefixes,
      isServiceable: zone.isServiceable,
      activeFeePaise: zone.rates[0] ? Number(zone.rates[0].feePaise) : null,
    }));

    return matchShippingZoneForPin(normalized, postalCode);
  },
};

export interface ShippingDependencies {
  repository: ShippingRepository;
}

const defaultDeps: ShippingDependencies = {
  repository: prismaShippingRepository,
};

export async function resolveShippingRateForPin(
  postalCode: string,
  deps: ShippingDependencies = defaultDeps,
  now: Date = new Date(),
): Promise<ShippingQuoteResult> {
  if (!/^\d{6}$/.test(postalCode)) {
    throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Invalid 6-digit PIN code.');
  }

  const rate = await deps.repository.findActiveRateForPin(postalCode, now);
  if (!rate) {
    throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Delivery is not available for this PIN code.');
  }
  return rate;
}
