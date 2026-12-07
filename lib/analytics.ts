/**
 * Pure analytics computation engine for the AERIQ Kenya Admin Console.
 * Computes revenue series, conversion funnel, route performance, payment share,
 * cabin distribution, and passenger manifest summaries without side effects.
 */

import { usdToKes } from './money';
import type {
  AuditEvent,
  Booking,
  FeedbackLog,
  Flight,
  Payment,
  SearchLog,
} from './types';

export type TimeframeOption = '7d' | '30d' | '90d' | 'all';

export interface DailySeriesPoint {
  date: string; // YYYY-MM-DD
  label: string;
  revenueKes: number;
  bookingsCount: number;
  searchesCount: number;
}

export interface RouteMetric {
  route: string;
  origin: string;
  dest: string;
  bookingsCount: number;
  ticketedCount: number;
  searchesCount: number;
  revenueKes: number;
  avgTicketKes: number;
}

export interface PaymentMethodMetric {
  method: string;
  count: number;
  amountKes: number;
  sharePct: number;
}

export interface CabinMetric {
  cabin: string;
  count: number;
  revenueKes: number;
  sharePct: number;
}

export interface FunnelStep {
  id: string;
  label: string;
  count: number;
  conversionPct: number;
}

export interface AdminAnalyticsSummary {
  timeframe: TimeframeOption;
  kpis: {
    revenueKes: number;
    grossBookings: number;
    ticketedCount: number;
    cancelledCount: number;
    activeHoldsCount: number;
    avgOrderKes: number;
    conversionRatePct: number;
    totalSearches: number;
    aiSearchSharePct: number;
    passengersCarried: number;
    avgFeedbackRating: number;
  };
  dailySeries: DailySeriesPoint[];
  funnel: FunnelStep[];
  topRoutes: RouteMetric[];
  paymentMethods: PaymentMethodMetric[];
  cabinMix: CabinMetric[];
  documentBreakdown: {
    kenyanNationalId: number;
    passport: number;
  };
}

function getCutoffMs(timeframe: TimeframeOption, nowMs: number): number {
  if (timeframe === '7d') return nowMs - 7 * 86_400_000;
  if (timeframe === '30d') return nowMs - 30 * 86_400_000;
  if (timeframe === '90d') return nowMs - 90 * 86_400_000;
  return 0;
}

function toKes(amount: number, currency: 'KES' | 'USD', fxRate: number): number {
  return currency === 'USD' ? usdToKes(amount, fxRate) : amount;
}

function formatNairobiDay(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function computeAdminAnalytics(params: {
  bookings: Booking[];
  flights: Flight[];
  payments: Payment[];
  searchLogs: SearchLog[];
  auditEvents: AuditEvent[];
  feedbackLogs: FeedbackLog[];
  activeHoldsCount: number;
  fxRate: number;
  timeframe: TimeframeOption;
  nowMs?: number;
}): AdminAnalyticsSummary {
  const nowMs = params.nowMs ?? Date.now();
  const cutoff = getCutoffMs(params.timeframe, nowMs);

  const inRange = (iso: string) => {
    if (cutoff === 0) return true;
    const ms = new Date(iso).getTime();
    return Number.isFinite(ms) && ms >= cutoff;
  };

  const bookings = params.bookings.filter((b) => inRange(b.createdAt));
  const searches = params.searchLogs.filter((s) => inRange(s.createdAt));
  const payments = params.payments.filter((p) => inRange(p.createdAt));
  const feedbacks = params.feedbackLogs.filter((f) => inRange(f.createdAt));

  const flightMap = new Map(params.flights.map((f) => [f.id, f]));

  const ticketed = bookings.filter((b) => b.status === 'ticketed' || b.status === 'paid');
  const cancelled = bookings.filter((b) => b.status === 'cancelled');
  const heldOrPaid = bookings.filter(
    (b) => b.status === 'held' || b.status === 'pending_payment' || b.status === 'paid' || b.status === 'ticketed'
  );

  const revenueKes = ticketed.reduce(
    (sum, b) => sum + toKes(b.total, b.currency, params.fxRate),
    0
  );
  const avgOrderKes = ticketed.length > 0 ? Math.round(revenueKes / ticketed.length) : 0;

  const totalSearches = searches.length;
  const aiSearches = searches.filter((s) => s.source === 'ai').length;
  const aiSearchSharePct =
    totalSearches > 0 ? Math.round((aiSearches / totalSearches) * 100) : 0;

  const funnelBase = Math.max(totalSearches, bookings.length, 1);
  const conversionRatePct = Math.min(
    100,
    Math.round((ticketed.length / funnelBase) * 1000) / 10
  );

  const funnel: FunnelStep[] = [
    {
      id: 'searches',
      label: 'Flight Searches',
      count: totalSearches,
      conversionPct: 100,
    },
    {
      id: 'drafts',
      label: 'Checkouts Started',
      count: bookings.length,
      conversionPct: totalSearches > 0 ? Math.min(100, Math.round((bookings.length / totalSearches) * 100)) : 100,
    },
    {
      id: 'holds',
      label: 'Seats Held / Pay Init',
      count: heldOrPaid.length,
      conversionPct: bookings.length > 0 ? Math.round((heldOrPaid.length / bookings.length) * 100) : 0,
    },
    {
      id: 'ticketed',
      label: 'Ticketed & Paid',
      count: ticketed.length,
      conversionPct: bookings.length > 0 ? Math.round((ticketed.length / bookings.length) * 100) : 0,
    },
  ];

  // Build daily series over the window (7 days for '7d', 14 days for '30d'/'90d'/'all')
  const seriesDays = params.timeframe === '7d' ? 7 : 14;
  const dayBuckets = new Map<string, DailySeriesPoint>();
  for (let i = seriesDays - 1; i >= 0; i--) {
    const d = new Date(nowMs - i * 86_400_000);
    const ymd = formatNairobiDay(d);
    const label = new Intl.DateTimeFormat('en-KE', {
      timeZone: 'Africa/Nairobi',
      month: 'short',
      day: 'numeric',
    }).format(d);
    dayBuckets.set(ymd, {
      date: ymd,
      label,
      revenueKes: 0,
      bookingsCount: 0,
      searchesCount: 0,
    });
  }

  for (const b of bookings) {
    const ymd = formatNairobiDay(b.createdAt);
    const bucket = dayBuckets.get(ymd);
    if (bucket) {
      bucket.bookingsCount += 1;
      if (b.status === 'ticketed' || b.status === 'paid') {
        bucket.revenueKes += toKes(b.total, b.currency, params.fxRate);
      }
    }
  }
  for (const s of searches) {
    const ymd = formatNairobiDay(s.createdAt);
    const bucket = dayBuckets.get(ymd);
    if (bucket) {
      bucket.searchesCount += 1;
    }
  }

  // Route aggregation
  const routeStats = new Map<string, RouteMetric>();
  const ensureRoute = (origin: string, dest: string) => {
    const key = `${origin}-${dest}`;
    if (!routeStats.has(key)) {
      routeStats.set(key, {
        route: `${origin} → ${dest}`,
        origin,
        dest,
        bookingsCount: 0,
        ticketedCount: 0,
        searchesCount: 0,
        revenueKes: 0,
        avgTicketKes: 0,
      });
    }
    return routeStats.get(key)!;
  };

  for (const s of searches) {
    ensureRoute(s.origin, s.dest).searchesCount += 1;
  }
  for (const b of bookings) {
    const fl = flightMap.get(b.flightId);
    if (!fl) continue;
    const item = ensureRoute(fl.origin, fl.dest);
    item.bookingsCount += 1;
    if (b.status === 'ticketed' || b.status === 'paid') {
      item.ticketedCount += 1;
      item.revenueKes += toKes(b.total, b.currency, params.fxRate);
    }
  }

  const topRoutes = Array.from(routeStats.values())
    .map((r) => ({
      ...r,
      avgTicketKes: r.ticketedCount > 0 ? Math.round(r.revenueKes / r.ticketedCount) : 0,
    }))
    .sort((a, b) => b.revenueKes - a.revenueKes || b.searchesCount - a.searchesCount)
    .slice(0, 8);

  // Payment method mix
  const payMap = new Map<string, { count: number; amountKes: number }>();
  const successPayments = payments.filter((p) => p.status === 'success');
  for (const p of successPayments) {
    const prev = payMap.get(p.method) ?? { count: 0, amountKes: 0 };
    prev.count += 1;
    prev.amountKes += toKes(p.amount, p.currency, params.fxRate);
    payMap.set(p.method, prev);
  }
  const totalPayKes = Array.from(payMap.values()).reduce((s, v) => s + v.amountKes, 0);
  const paymentMethods: PaymentMethodMetric[] = Array.from(payMap.entries())
    .map(([method, val]) => ({
      method,
      count: val.count,
      amountKes: val.amountKes,
      sharePct: totalPayKes > 0 ? Math.round((val.amountKes / totalPayKes) * 100) : 0,
    }))
    .sort((a, b) => b.amountKes - a.amountKes);

  // Cabin mix
  const cabinMap = new Map<string, { count: number; revenueKes: number }>();
  for (const b of ticketed) {
    const prev = cabinMap.get(b.cabin) ?? { count: 0, revenueKes: 0 };
    prev.count += 1;
    prev.revenueKes += toKes(b.total, b.currency, params.fxRate);
    cabinMap.set(b.cabin, prev);
  }
  const cabinMix: CabinMetric[] = (['economy', 'premium', 'business'] as const).map((cabin) => {
    const val = cabinMap.get(cabin) ?? { count: 0, revenueKes: 0 };
    return {
      cabin,
      count: val.count,
      revenueKes: val.revenueKes,
      sharePct: revenueKes > 0 ? Math.round((val.revenueKes / revenueKes) * 100) : 0,
    };
  });

  // Passenger manifest doc breakdown
  let kenyanNationalId = 0;
  let passport = 0;
  let passengersCarried = 0;
  for (const b of bookings) {
    passengersCarried += b.passengers.length || b.adults + b.children;
    for (const p of b.passengers) {
      if (p.docType === 'id') kenyanNationalId++;
      else passport++;
    }
  }

  const avgFeedbackRating =
    feedbacks.length > 0
      ? Math.round((feedbacks.reduce((s, f) => s + f.rating, 0) / feedbacks.length) * 10) / 10
      : 4.8;

  return {
    timeframe: params.timeframe,
    kpis: {
      revenueKes,
      grossBookings: bookings.length,
      ticketedCount: ticketed.length,
      cancelledCount: cancelled.length,
      activeHoldsCount: params.activeHoldsCount,
      avgOrderKes,
      conversionRatePct,
      totalSearches,
      aiSearchSharePct,
      passengersCarried,
      avgFeedbackRating,
    },
    dailySeries: Array.from(dayBuckets.values()),
    funnel,
    topRoutes,
    paymentMethods,
    cabinMix,
    documentBreakdown: {
      kenyanNationalId,
      passport,
    },
  };
}
