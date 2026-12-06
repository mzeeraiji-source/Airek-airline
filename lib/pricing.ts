/**
 * Deterministic dynamic flight pricing, tax calculation, and cancellation refund logic.
 */

import type { CabinClass, CurrencyCode, FareIncludes, TripScope } from './types';

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

export function getWeekdayFactor(depAt: Date): number {
  // Friday (5) and Sunday (0) peak demand in Kenyan domestic & regional corridors
  const day = depAt.getUTCDay();
  if (day === 5 || day === 0) return 1.15;
  if (day === 1 || day === 4) return 1.06;
  if (day === 2 || day === 3) return 0.94;
  return 1.0;
}

export function getCabinMultiplier(cabin: CabinClass): number {
  if (cabin === 'business') return 3.4;
  if (cabin === 'premium') return 1.7;
  return 1.0;
}

export function roundFare(amount: number, currency: CurrencyCode): number {
  if (currency === 'KES') {
    return Math.max(1000, Math.round(amount / 100) * 100);
  }
  return Math.max(50, Math.round(amount / 5) * 5);
}

export function calculateDynamicFare(params: {
  basePrice: number;
  currency: CurrencyCode;
  depAt: Date;
  now: Date;
  cabin: CabinClass;
  flightSeed: string;
}): number {
  const { basePrice, currency, depAt, now, cabin, flightSeed } = params;
  const daysOut = Math.max(0, (depAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const urgencyFactor = 1 + 0.6 * Math.max(0, 21 - daysOut) / 21;
  const weekdayFactor = getWeekdayFactor(depAt);
  const noise = 0.92 + hashSeed(`${flightSeed}:${cabin}`) * 0.16; // +-8%
  const raw = basePrice * weekdayFactor * urgencyFactor * noise * getCabinMultiplier(cabin);
  return roundFare(raw, currency);
}

export function buildFareIncludes(cabin: CabinClass, bagKg: number, scope: TripScope): FareIncludes {
  if (cabin === 'business') {
    return {
      cabinBagKg: 12,
      checkedBagKg: Math.max(32, bagKg + 15),
      seatSelection: 'All seats & extra legroom included',
      changes: 'Free date changes up to 3h before departure',
      refund: '85% refundable up to 24h before departure',
      meal: scope === 'international' ? 'Three-course dining & drinks' : 'Hot refreshment & beverage',
      lounge: true,
      priorityBoarding: true,
    };
  }
  if (cabin === 'premium') {
    return {
      cabinBagKg: 10,
      checkedBagKg: Math.max(25, bagKg + 8),
      seatSelection: 'Standard seats free, 50% off legroom',
      changes: scope === 'domestic' ? 'Change fee KSh 1,500' : 'Change fee $45',
      refund: 'Partial refund up to 48h before departure',
      meal: scope === 'international' ? 'Upgraded hot meal & beverage' : 'Snack box & juice',
      lounge: false,
      priorityBoarding: true,
    };
  }
  return {
    cabinBagKg: 7,
    checkedBagKg: bagKg,
    seatSelection: 'Standard seats free at booking',
    changes: scope === 'domestic' ? 'Change fee KSh 2,500' : 'Change fee $80',
    refund: 'Rule-based refund up to 24h before departure',
    meal: scope === 'international' ? 'Standard meal & water' : 'Light snack & water',
    lounge: false,
    priorityBoarding: false,
  };
}

export function calculateTaxes(subtotal: number, scope: TripScope): number {
  const rate = scope === 'domestic' ? 0.16 : 0.18;
  return Math.round(subtotal * rate);
}

export function calculateCancellationRefund(params: {
  total: number;
  hoursToDeparture: number;
}): { refundPercent: number; refundAmount: number; policyLabel: string } {
  const { total, hoursToDeparture } = params;
  if (hoursToDeparture >= 72) {
    return {
      refundPercent: 85,
      refundAmount: Math.round(total * 0.85),
      policyLabel: '72+ hours before departure (85% refund)',
    };
  }
  if (hoursToDeparture >= 24) {
    return {
      refundPercent: 50,
      refundAmount: Math.round(total * 0.5),
      policyLabel: '24–71 hours before departure (50% refund)',
    };
  }
  if (hoursToDeparture >= 6) {
    return {
      refundPercent: 20,
      refundAmount: Math.round(total * 0.2),
      policyLabel: '6–23 hours before departure (20% refund)',
    };
  }
  return {
    refundPercent: 0,
    refundAmount: 0,
    policyLabel: 'Under 6 hours to departure (non-refundable)',
  };
}
