'use client';

/**
 * Interactive SVG analytics visualizations for the AERIQ Admin Operations Console.
 * Designed with clean typography, tabular numerals, zero external dependencies,
 * and responsive dark/light contrast.
 */

import React, { useState } from 'react';
import { formatMoney } from '@/lib/money';
import type {
  CabinMetric,
  DailySeriesPoint,
  FunnelStep,
  PaymentMethodMetric,
} from '@/lib/analytics';

export function RevenueTrendChart({ series }: { series: DailySeriesPoint[] }) {
  const [metric, setMetric] = useState<'revenue' | 'searches'>('revenue');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxVal = Math.max(
    1,
    ...series.map((d) => (metric === 'revenue' ? d.revenueKes : d.searchesCount))
  );

  const activePoint =
    hoverIdx !== null ? series[hoverIdx] : series[series.length - 1] ?? null;

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-bold">
            {metric === 'revenue' ? 'Daily Revenue Trend (KES)' : 'Daily Flight Search Demand'}
          </h3>
          {activePoint && (
            <p className="mt-0.5 text-xs text-[var(--muted)] tabular-nums">
              {activePoint.label}:{' '}
              <span className="font-semibold text-[var(--text)]">
                {metric === 'revenue'
                  ? formatMoney(activePoint.revenueKes, 'KES')
                  : `${activePoint.searchesCount} searches`}
              </span>{' '}
              · {activePoint.bookingsCount} booking(s)
            </p>
          )}
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMetric('revenue')}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition ${
              metric === 'revenue'
                ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Revenue
          </button>
          <button
            type="button"
            onClick={() => setMetric('searches')}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition ${
              metric === 'searches'
                ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Searches
          </button>
        </div>
      </div>

      <div className="mt-5 flex h-48 items-end gap-1.5 sm:gap-2">
        {series.map((pt, idx) => {
          const val = metric === 'revenue' ? pt.revenueKes : pt.searchesCount;
          const pct = Math.max(6, Math.round((val / maxVal) * 100));
          const isActive = hoverIdx === idx;
          return (
            <button
              key={pt.date}
              type="button"
              onMouseEnter={() => setHoverIdx(idx)}
              onFocus={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              aria-label={`${pt.label}: ${
                metric === 'revenue' ? formatMoney(pt.revenueKes, 'KES') : `${pt.searchesCount} searches`
              }`}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
            >
              <div className="relative flex w-full flex-1 items-end">
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full rounded-t-lg transition-all ${
                    val === 0
                      ? 'bg-slate-200 dark:bg-slate-800'
                      : isActive
                        ? 'bg-[#F5B301]'
                        : metric === 'revenue'
                          ? 'bg-[#1E9BFF] group-hover:bg-[#F5B301]'
                          : 'bg-[#0B1F3A] group-hover:bg-[#1E9BFF] dark:bg-sky-500'
                  }`}
                />
              </div>
              <span className="w-full truncate text-center text-[10px] text-[var(--muted)] tabular-nums">
                {pt.label.split(' ')[1] || pt.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ConversionFunnelChart({ steps }: { steps: FunnelStep[] }) {
  const top = Math.max(1, steps[0]?.count ?? 1);
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
      <h3 className="font-display text-sm font-bold">Booking Conversion Funnel</h3>
      <p className="mt-0.5 text-xs text-[var(--muted)]">
        Progression from search discovery to M-Pesa / Card ticketing
      </p>
      <div className="mt-4 space-y-3.5">
        {steps.map((s, idx) => {
          const widthPct = Math.max(8, Math.round((s.count / top) * 100));
          const barColor =
            idx === 0
              ? 'bg-[#0B1F3A] dark:bg-slate-600'
              : idx === 1
                ? 'bg-[#12315C] dark:bg-sky-700'
                : idx === 2
                  ? 'bg-[#1E9BFF]'
                  : 'bg-[#16A34A]';
          return (
            <div key={s.id}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium">{s.label}</span>
                <span className="font-mono-code font-semibold tabular-nums">
                  {s.count} <span className="text-[var(--muted)]">({s.conversionPct}%)</span>
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  style={{ width: `${widthPct}%` }}
                  className={`h-full rounded-full transition-all ${barColor}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ShareBreakdownPanel({
  paymentMethods,
  cabinMix,
  docBreakdown,
}: {
  paymentMethods: PaymentMethodMetric[];
  cabinMix: CabinMetric[];
  docBreakdown: { kenyanNationalId: number; passport: number };
}) {
  const totalDocs = Math.max(1, docBreakdown.kenyanNationalId + docBreakdown.passport);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
        <h3 className="font-display text-sm font-bold">Payment Method Share</h3>
        <div className="mt-3 space-y-3">
          {paymentMethods.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">No completed payments in selected window.</p>
          ) : (
            paymentMethods.map((pm) => (
              <div key={pm.method}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-semibold uppercase">{pm.method}</span>
                  <span className="tabular-nums text-[var(--muted)]">
                    {formatMoney(pm.amountKes, 'KES')} ({pm.sharePct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    style={{ width: `${Math.max(4, pm.sharePct)}%` }}
                    className={`h-full rounded-full ${
                      pm.method === 'mpesa' ? 'bg-[#16A34A]' : 'bg-[#1E9BFF]'
                    }`}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
        <h3 className="font-display text-sm font-bold">Cabin Revenue Split</h3>
        <div className="mt-3 space-y-3">
          {cabinMix.map((c) => (
            <div key={c.cabin}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-semibold capitalize">{c.cabin}</span>
                <span className="tabular-nums text-[var(--muted)]">
                  {c.count} tkt · {c.sharePct}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  style={{ width: `${Math.max(4, c.sharePct)}%` }}
                  className="h-full rounded-full bg-[#F5B301]"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
        <h3 className="font-display text-sm font-bold">Passenger Document Mix</h3>
        <div className="mt-3 space-y-3">
          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-semibold">Kenyan National ID</span>
              <span className="tabular-nums text-[var(--muted)]">
                {docBreakdown.kenyanNationalId} (
                {Math.round((docBreakdown.kenyanNationalId / totalDocs) * 100)}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                style={{
                  width: `${Math.max(4, Math.round((docBreakdown.kenyanNationalId / totalDocs) * 100))}%`,
                }}
                className="h-full rounded-full bg-[#0B1F3A] dark:bg-[#1E9BFF]"
              />
            </div>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-semibold">Passport (Intl / Regional)</span>
              <span className="tabular-nums text-[var(--muted)]">
                {docBreakdown.passport} ({Math.round((docBreakdown.passport / totalDocs) * 100)}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                style={{
                  width: `${Math.max(4, Math.round((docBreakdown.passport / totalDocs) * 100))}%`,
                }}
                className="h-full rounded-full bg-[#1E9BFF]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
