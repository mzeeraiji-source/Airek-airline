/**
 * Currency formatting and KES/USD conversion helpers.
 */

import type { CurrencyCode } from './types';

export const DEFAULT_USD_KES_RATE = 129;

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const rounded = Math.round(amount);
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return currency === 'KES' ? `KSh ${formatted}` : `$${formatted}`;
}

export function usdToKes(usd: number, rate: number = DEFAULT_USD_KES_RATE): number {
  return Math.round(usd * rate);
}

export function kesToUsd(kes: number, rate: number = DEFAULT_USD_KES_RATE): number {
  if (rate <= 0) return Math.round(kes / DEFAULT_USD_KES_RATE);
  return Math.round(kes / rate);
}

export function convertMoney(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  usdKesRate: number = DEFAULT_USD_KES_RATE
): number {
  if (from === to) return Math.round(amount);
  return from === 'USD' ? usdToKes(amount, usdKesRate) : kesToUsd(amount, usdKesRate);
}
