'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { ArrowLeft, Briefcase, Plane, SlidersHorizontal } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { AirlineLogo } from '@/components/brand/AirlineLogo';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { getCopy } from '@/lib/i18n';
import { convertMoney, formatMoney, usdToKes } from '@/lib/money';
import type { CabinClass, FlightSearchResult } from '@/lib/types';

interface DateStripItem {
  day: string;
  minPrice: number | null;
  currency: 'KES' | 'USD';
  count: number;
}

function formatEatTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatStripParts(ymd: string): { weekday: string; dayNum: string; full: string } {
  const d = new Date(`${ymd}T12:00:00+03:00`);
  const weekday = new Intl.DateTimeFormat('en-KE', {
    timeZone: 'Africa/Nairobi',
    weekday: 'short',
  }).format(d);
  const dayNum = new Intl.DateTimeFormat('en-KE', {
    timeZone: 'Africa/Nairobi',
    day: 'numeric',
  }).format(d);
  const full = new Intl.DateTimeFormat('en-KE', {
    timeZone: 'Africa/Nairobi',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(d);
  return { weekday, dayNum, full };
}

function SearchResultsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { lang, currency } = useAeriq();
  const t = getCopy(lang);

  const [fallbackDate] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(
      new Date(Date.now() + 2 * 86_400_000)
    )
  );
  const origin = (searchParams.get('origin') || 'NBO').toUpperCase();
  const dest = (searchParams.get('dest') || 'MBA').toUpperCase();
  const date = searchParams.get('date') || fallbackDate;
  const cabin = (searchParams.get('cabin') || 'economy') as CabinClass;
  const adults = searchParams.get('adults') || '1';
  const children = searchParams.get('children') || '0';
  const infants = searchParams.get('infants') || '0';
  const filter = searchParams.get('filter') || 'cheapest';

  const queryKey = `${origin}|${dest}|${date}|${cabin}|${filter}`;
  const [loadedKey, setLoadedKey] = useState('');
  const [results, setResults] = useState<FlightSearchResult[]>([]);
  const [dateStrip, setDateStrip] = useState<DateStripItem[]>([]);
  const [fxRate, setFxRate] = useState(129);
  const [errorMsg, setErrorMsg] = useState('');
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ origin, dest, date, cabin, filter });
    fetch(`/api/flights/search?${qs.toString()}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        if (json.success && json.data) {
          setResults(json.data.results);
          setDateStrip(json.data.dateStrip);
          setFxRate(json.data.fxRate || 129);
          setErrorMsg('');
        } else {
          setErrorMsg(json.error || 'Could not load flights.');
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Network error loading flight results.');
      })
      .finally(() => {
        if (active) setLoadedKey(queryKey);
      });

    return () => {
      active = false;
    };
  }, [origin, dest, date, cabin, filter, queryKey]);

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set(key, val);
    router.push(`/search?${next.toString()}`);
  };

  const chips = [
    { id: 'cheapest', label: t.cheapest },
    { id: 'fastest', label: t.fastest },
    { id: 'nonstop', label: t.nonstop },
    { id: 'morning', label: t.morning },
  ];

  const paxCount = parseInt(adults, 10) + parseInt(children, 10) + parseInt(infants, 10);
  const firstResult = results[0];
  const originCity = firstResult?.originAirport.city || origin;
  const destCity = firstResult?.destAirport.city || dest;
  const isIntlSearch = firstResult?.flight.scope === 'international';

  return (
    <div>
      {/* Navy Curved Search Header matching video */}
      <div className="bg-gradient-to-b from-[#0B1F3A] to-[#112A4C] pb-5 pt-4 text-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/?autostart=1"
              aria-label="Back to home search"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="text-center">
              <p className="font-display text-sm font-bold sm:text-base">
                {originCity} ✈ {destCity}
              </p>
              <p className="text-xs text-sky-200/85">
                {formatStripParts(date).full} · {paxCount} {paxCount === 1 ? 'Adult' : 'Pax'} ·{' '}
                <span className="capitalize">{cabin}</span>
              </p>
            </div>

            <Link
              href="/?autostart=1"
              aria-label="Edit search"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </Link>
          </div>

          {/* Big Route Display */}
          <div className="mt-4 flex items-center justify-center gap-6">
            <span className="font-mono-code text-2xl font-extrabold tracking-wide">{origin}</span>
            <div className="flex items-center gap-2 text-sky-300">
              <span className="h-px w-10 border-t border-dashed border-sky-300/60" />
              <Plane className="h-4 w-4 text-white" />
              <span className="h-px w-10 border-t border-dashed border-sky-300/60" />
            </div>
            <span className="font-mono-code text-2xl font-extrabold tracking-wide">{dest}</span>
          </div>

          {/* Embedded 5-Day Date Strip */}
          <div className="mt-5 grid grid-cols-5 gap-2">
            {dateStrip.map((item) => {
              const isSelected = item.day === date;
              const parts = formatStripParts(item.day);
              const displayPrice =
                item.minPrice !== null
                  ? formatMoney(
                      currency === item.currency
                        ? item.minPrice
                        : convertMoney(item.minPrice, item.currency, currency, fxRate),
                      currency
                    )
                  : '—';
              return (
                <button
                  key={item.day}
                  type="button"
                  onClick={() => updateParam('date', item.day)}
                  className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl px-1.5 py-2 text-center transition ${
                    isSelected
                      ? 'bg-white text-[#0B1F3A] shadow-md'
                      : 'bg-white/10 text-white hover:bg-white/15'
                  }`}
                >
                  <span className="text-[10px] font-medium opacity-75">{parts.weekday}</span>
                  <span className="text-sm font-bold leading-tight">{parts.dayNum}</span>
                  <span className="mt-0.5 text-[11px] font-semibold tabular-nums opacity-90">
                    {displayPrice}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
        {/* Interactive Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) => {
            const active = filter === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => updateParam('filter', c.id)}
                className={`min-h-[38px] rounded-full px-4 text-xs font-semibold transition whitespace-nowrap ${
                  active
                    ? 'bg-[#0B1F3A] text-white shadow-sm dark:bg-[#1E9BFF] dark:text-slate-950'
                    : 'border border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <p className="mt-3 text-xs text-[var(--muted)]">
          {loading
            ? 'Searching live schedules...'
            : `${results.length} ${results.length === 1 ? 'flight' : 'flights'} found · ${
                isIntlSearch
                  ? `USD with KSh estimate at KSh ${fxRate}/$1`
                  : 'Prices in Kenya Shilling (KSh)'
              }`}
        </p>

        {/* Results List */}
        <div className="mt-3 space-y-3">
          {loading ? (
            Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
              >
                <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-700" />
                <div className="mt-4 h-7 w-full rounded bg-slate-100 dark:bg-slate-800" />
              </div>
            ))
          ) : errorMsg ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {errorMsg}
            </div>
          ) : results.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center">
              <Plane className="mx-auto h-8 w-8 text-[var(--muted)]" />
              <p className="mt-3 text-base font-semibold">{t.noFlights}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Try clearing the filter or selecting a nearby date in the strip above.
              </p>
              <button
                type="button"
                onClick={() => updateParam('filter', 'cheapest')}
                className="mt-4 min-h-[44px] rounded-xl bg-[#0B1F3A] px-5 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
              >
                {t.clearFilters}
              </button>
            </div>
          ) : (
            results.map((item, idx) => {
              const {
                flight,
                airlineInfo,
                originAirport,
                destAirport,
                aircraftInfo,
                selectedFare,
                badges,
                arrivesNextDay,
              } = item;
              const depLocal = formatEatTime(flight.depAt, originAirport.tz);
              const arrLocal = formatEatTime(flight.arrAt, destAirport.tz);
              const isIntl = flight.scope === 'international';
              const primaryPrice =
                isIntl && selectedFare.currency === 'USD'
                  ? formatMoney(selectedFare.price, 'USD')
                  : formatMoney(selectedFare.price, selectedFare.currency);
              const kesEquiv =
                isIntl && selectedFare.currency === 'USD'
                  ? formatMoney(usdToKes(selectedFare.price, fxRate), 'KES')
                  : null;

              const flightHref = `/flight/${flight.id}?cabin=${cabin}&adults=${adults}&children=${children}&infants=${infants}`;

              return (
                <motion.div
                  key={flight.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05, duration: 0.22 }}
                >
                  <Link
                    href={flightHref}
                    className="block rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-xs transition hover:border-[#1E9BFF] hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <AirlineLogo
                          code={airlineInfo.code}
                          name={airlineInfo.name}
                          color={airlineInfo.accentColor}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[#0B1F3A] dark:text-white">
                            {airlineInfo.name}
                          </p>
                          <p className="font-mono-code truncate text-xs text-[var(--muted)]">
                            {flight.flightNo} · {aircraftInfo.name}
                          </p>
                        </div>
                      </div>

                      {badges.length > 0 && (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#16A34A] dark:bg-emerald-950/40 dark:text-emerald-400">
                          {badges[0]}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
                      <div className="flex items-center gap-4">
                        <div>
                          <p className="font-mono-code text-2xl font-bold tabular-nums">{depLocal}</p>
                          <p className="font-mono-code text-xs text-[var(--muted)]">{flight.origin}</p>
                        </div>

                        <div className="flex flex-1 flex-col items-center">
                          <span className="text-[11px] font-medium text-[var(--muted)]">
                            {formatDuration(flight.durationMin)}
                          </span>
                          <div className="my-1.5 flex w-full items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                            <span className="h-px flex-1 bg-[var(--border)]" />
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                          </div>
                          <span
                            className={`text-[11px] font-semibold ${
                              flight.stops === 0
                                ? 'text-[#1E9BFF]'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {flight.stops === 0
                              ? 'Nonstop'
                              : `${flight.stops} stop via ${flight.via || 'ADD'}`}
                          </span>
                        </div>

                        <div className="text-right">
                          <p className="font-mono-code text-2xl font-bold tabular-nums">
                            {arrLocal}
                            {arrivesNextDay && (
                              <sup className="ml-0.5 text-xs font-semibold text-[#F5B301]">+1</sup>
                            )}
                          </p>
                          <p className="font-mono-code text-xs text-[var(--muted)]">{flight.dest}</p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 sm:block sm:border-t-0 sm:pl-6 sm:pt-0 sm:text-right">
                        <div>
                          <p className="text-xl font-extrabold tabular-nums text-[#0B1F3A] dark:text-white">
                            {primaryPrice}
                          </p>
                          {kesEquiv && (
                            <p className="text-xs tabular-nums text-[var(--muted)]">≈ {kesEquiv}</p>
                          )}
                        </div>
                        <p className="mt-1 text-xs font-semibold text-[#1E9BFF]">Select fare →</p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-xs text-[var(--muted)]">
                      <span className="flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5" />
                        <span>
                          {selectedFare.includes.checkedBagKg} kg bag ·{' '}
                          <span className="capitalize">{cabin}</span>
                        </span>
                      </span>
                      <span>Demo fare · EAT (UTC+3)</span>
                    </div>
                  </Link>
                </motion.div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-8 text-center text-sm">Loading flights...</div>}>
        <SearchResultsContent />
      </Suspense>
    </AppShell>
  );
}
