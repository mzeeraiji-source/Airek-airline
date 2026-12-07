'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  Calendar,
  ChevronRight,
  Globe2,
  Info,
  MapPin,
  Plane,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { getCopy, getNairobiGreeting } from '@/lib/i18n';
import { convertMoney, formatMoney, usdToKes } from '@/lib/money';
import { AirlineLogo } from '@/components/brand/AirlineLogo';
import type { Airline, Airport, CabinClass, Destination, TripScope } from '@/lib/types';

interface HomeClientProps {
  airports: Airport[];
  airlines: Airline[];
  destinations: Destination[];
  minFareByDest: Record<string, { price: number; currency: 'KES' | 'USD' }>;
  fxRate: number;
}

function defaultTomorrowEat(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + 2 * 86_400_000));
}

function DestinationFallbackArt({ iata, city }: { iata: string; city: string }) {
  const palettes: Record<string, [string, string]> = {
    KIS: ['#0E7490', '#155E75'],
    UKA: ['#0284C7', '#0F766E'],
    EDL: ['#1E3A8A', '#0F172A'],
    KGL: ['#065F46', '#0B1F3A'],
    ADD: ['#7C2D12', '#1E293B'],
    JNB: ['#4338CA', '#0B1F3A'],
  };
  const [from, to] = palettes[iata] ?? ['#12315C', '#0B1F3A'];
  return (
    <div
      className="relative flex h-full w-full items-end overflow-hidden p-4"
      style={{ background: `linear-gradient(135deg, ${from} 0%, ${to} 100%)` }}
    >
      <svg
        viewBox="0 0 240 120"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        aria-hidden="true"
      >
        <path d="M0 95 Q60 60 120 82 T240 70 L240 120 L0 120 Z" fill="#FFFFFF" />
        <circle cx="190" cy="30" r="18" fill="#F5B301" />
      </svg>
      <span className="sr-only">{city}</span>
    </div>
  );
}

export function HomeClient({
  airports,
  airlines,
  destinations,
  minFareByDest,
  fxRate,
}: HomeClientProps) {
  const router = useRouter();
  const { profile, lang, currency, showToast } = useAeriq();
  const t = getCopy(lang);
  const greeting = getNairobiGreeting(lang);

  const [scope, setScope] = useState<TripScope>('domestic');
  const [origin, setOrigin] = useState('NBO');
  const [dest, setDest] = useState('MBA');
  const [date, setDate] = useState(defaultTomorrowEat);
  const [returnDate, setReturnDate] = useState('');
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [cabin, setCabin] = useState<CabinClass>('economy');
  const [paxOpen, setPaxOpen] = useState(false);

  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const domesticAirports = useMemo(
    () => airports.filter((a) => a.scope === 'domestic'),
    [airports]
  );
  const internationalAirports = useMemo(
    () => airports.filter((a) => a.scope === 'international'),
    [airports]
  );

  const originAirport = airports.find((a) => a.iata === origin) ?? airports[0];
  const destAirport = airports.find((a) => a.iata === dest) ?? airports[2] ?? airports[0];
  const originOptions = airports;
  const destOptions = scope === 'domestic' ? domesticAirports : internationalAirports;

  const handleScopeSwitch = (nextScope: TripScope) => {
    setScope(nextScope);
    if (nextScope === 'domestic') {
      if (!domesticAirports.some((a) => a.iata === origin)) setOrigin('NBO');
      setDest(origin === 'MBA' ? 'NBO' : 'MBA');
    } else {
      setOrigin('NBO');
      setDest('LHR');
    }
  };

  const swapAirports = () => {
    const prevO = origin;
    const prevD = dest;
    setOrigin(prevD);
    setDest(prevO);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (origin === dest) {
      showToast('Departure and arrival airports must be different.', 'error');
      return;
    }
    const qs = new URLSearchParams({
      origin,
      dest,
      date,
      cabin,
      adults: String(adults),
      children: String(children),
      infants: String(infants),
      scope,
    });
    if (returnDate) qs.set('returnDate', returnDate);
    router.push(`/search?${qs.toString()}`);
  };

  const handleAiSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: aiQuery }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast(json.error || 'Could not interpret flight request', 'error');
        return;
      }
      const d = json.data;
      const targetDate = d.date || date;
      const qs = new URLSearchParams({
        origin: d.origin,
        dest: d.dest,
        date: targetDate,
        cabin: d.cabin || 'economy',
        adults: String(adults),
        children: String(children),
        infants: String(infants),
        scope: d.scope || 'domestic',
        filter: d.sortChip || 'cheapest',
      });
      router.push(`/search?${qs.toString()}`);
    } catch {
      showToast('Network error during Ask AERIQ search.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const kenyaDestinations = destinations.filter((d) => d.groupName === 'kenya');
  const abroadDestinations = destinations.filter((d) => d.groupName === 'abroad');

  const formatCardPrice = (iata: string) => {
    const base = minFareByDest[iata];
    if (!base) return null;
    if (base.currency === 'KES' && currency === 'USD') {
      return formatMoney(convertMoney(base.price, 'KES', 'USD', fxRate), 'USD');
    }
    if (base.currency === 'USD' && currency === 'KES') {
      return formatMoney(usdToKes(base.price, fxRate), 'KES');
    }
    return formatMoney(base.price, base.currency);
  };

  const firstName = profile?.fullName?.split(' ')[0];
  const initials = profile?.fullName
    ? profile.fullName
        .split(' ')
        .map((s) => s[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'KE';
  const totalPax = adults + children + infants;
  const cabinShort = cabin === 'economy' ? 'Eco' : cabin === 'premium' ? 'Prem' : 'Bus';

  return (
    <div>
      {/* Navy Curved Hero Header matching video */}
      <div className="bg-gradient-to-b from-[#0B1F3A] to-[#112A4C] pb-20 pt-5 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F5B301] text-xs font-extrabold text-[#0B1F3A]">
                {initials}
              </div>
              <div>
                <p className="text-xs text-sky-200/90">
                  {greeting}
                  {firstName ? ',' : ''}
                </p>
                <p className="font-display text-sm font-bold text-white">
                  {firstName || 'Kenya Traveler'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setScope('domestic');
                  setOrigin('NYK');
                  setDest('WIL');
                  showToast('Origin set to Nanyuki (NYK) — nearest airstrip to Meru', 'info');
                }}
                className="hidden items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-left text-xs text-sky-100 transition hover:bg-white/20 sm:inline-flex"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F5B301]" />
                <span>{t.meruNotice}</span>
              </button>
              <button
                type="button"
                aria-label="Flight alerts"
                onClick={() =>
                  showToast('M-Pesa STK Push & live seat holds active on all routes', 'info')
                }
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-[#0B1F3A]" />
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-col justify-between gap-2 md:flex-row md:items-end">
            <div>
              <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl [text-wrap:balance]">
                {t.heroHeading}
              </h1>
              <p className="mt-1 text-xs text-sky-200/85 sm:text-sm">{t.heroSubheading}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setScope('domestic');
                setOrigin('NYK');
                setDest('WIL');
                showToast('Origin set to Nanyuki (NYK) — nearest airstrip to Meru', 'info');
              }}
              className="mt-1 inline-flex items-start gap-1.5 text-left text-xs text-sky-200/85 sm:hidden"
            >
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F5B301]" />
              <span>{t.meruNotice}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Overlapping Navy Header */}
      <div className="mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
        <section className="-mt-14 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Left 7 cols: Floating Search Card matching video */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-lg sm:p-6 lg:col-span-7">
            {/* Segmented Pill Toggle with Spring Motion */}
            <div className="grid grid-cols-2 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800/80">
              {(['domestic', 'international'] as const).map((s) => {
                const active = scope === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleScopeSwitch(s)}
                    className={`relative min-h-[42px] rounded-xl px-4 py-1.5 text-xs font-semibold transition active:scale-[0.98] whitespace-nowrap ${
                      active
                        ? 'text-[#0B1F3A] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="home-scope-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 rounded-xl bg-white shadow-sm dark:bg-[#0B1F3A]"
                      />
                    )}
                    <span className="relative z-10">{s === 'domestic' ? t.domestic : t.international}</span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSearch} className="mt-4 space-y-3">
              {/* Stacked Airport Picker Boxes + Overlapping Swap Button matching video */}
              <div className="relative space-y-2.5">
                <div className="relative rounded-2xl border border-[var(--border)] bg-slate-50/70 px-3.5 py-2.5 focus-within:border-[#1E9BFF] dark:bg-slate-900">
                  <label htmlFor="origin-select" className="block text-[11px] font-medium text-[var(--muted)]">
                    {t.from}
                  </label>
                  <div className="mt-0.5 flex items-center gap-3 pr-10">
                    <span className="font-mono-code text-base font-extrabold text-[#0B1F3A] dark:text-white">
                      {origin}
                    </span>
                    <span className="h-4 w-px bg-[var(--border)]" />
                    <select
                      id="origin-select"
                      aria-label={t.from}
                      value={origin}
                      onChange={(e) => setOrigin(e.target.value)}
                      className="min-h-[34px] w-full truncate bg-transparent text-sm font-medium text-[var(--text)] outline-none"
                    >
                      {originOptions.map((ap) => (
                        <option key={ap.iata} value={ap.iata} className="bg-[var(--card)] text-[var(--text)]">
                          {ap.city} - {ap.name} ({ap.iata})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={swapAirports}
                  aria-label="Swap departure and arrival airports"
                  className="absolute right-4 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] text-[#0B1F3A] shadow-md transition hover:scale-105 hover:border-[#1E9BFF] dark:text-white"
                >
                  <ArrowLeftRight className="h-4 w-4 rotate-90" />
                </button>

                <div className="relative rounded-2xl border border-[var(--border)] bg-slate-50/70 px-3.5 py-2.5 focus-within:border-[#1E9BFF] dark:bg-slate-900">
                  <label htmlFor="dest-select" className="block text-[11px] font-medium text-[var(--muted)]">
                    {t.to}
                  </label>
                  <div className="mt-0.5 flex items-center gap-3 pr-10">
                    <span className="font-mono-code text-base font-extrabold text-[#0B1F3A] dark:text-white">
                      {dest}
                    </span>
                    <span className="h-4 w-px bg-[var(--border)]" />
                    <select
                      id="dest-select"
                      aria-label={t.to}
                      value={dest}
                      onChange={(e) => setDest(e.target.value)}
                      className="min-h-[34px] w-full truncate bg-transparent text-sm font-medium text-[var(--text)] outline-none"
                    >
                      {destOptions.map((ap) => (
                        <option key={ap.iata} value={ap.iata} className="bg-[var(--card)] text-[var(--text)]">
                          {ap.city} - {ap.name} ({ap.iata})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Departure + Travellers (and Cabin) row matching video */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-2xl border border-[var(--border)] bg-slate-50/70 px-3.5 py-2 dark:bg-slate-900">
                  <label htmlFor="dep-date" className="block text-[11px] font-medium text-[var(--muted)]">
                    {t.departure}
                  </label>
                  <input
                    id="dep-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="mt-0.5 min-h-[34px] w-full bg-transparent text-sm font-semibold outline-none"
                  />
                </div>

                <div className="rounded-2xl border border-[var(--border)] bg-slate-50/70 px-3.5 py-2 dark:bg-slate-900">
                  <label htmlFor="ret-date" className="block text-[11px] font-medium text-[var(--muted)]">
                    {t.returnOpt}
                  </label>
                  <input
                    id="ret-date"
                    type="date"
                    value={returnDate}
                    min={date}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="mt-0.5 min-h-[34px] w-full bg-transparent text-sm font-medium outline-none"
                  />
                </div>

                <div className="relative rounded-2xl border border-[var(--border)] bg-slate-50/70 px-3.5 py-2 dark:bg-slate-900">
                  <span className="block text-[11px] font-medium text-[var(--muted)]">
                    {t.passengers}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPaxOpen((v) => !v)}
                    className="mt-0.5 flex min-h-[34px] w-full items-center justify-between text-sm font-semibold"
                  >
                    <span className="truncate tabular-nums">
                      {totalPax} {totalPax === 1 ? 'Adult' : 'Pax'} · {cabinShort}
                    </span>
                    <Users className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                  </button>
                  {paxOpen && (
                    <div className="absolute right-0 top-[70px] z-30 w-64 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-xl">
                      {[
                        { label: 'Adults (12+)', val: adults, set: setAdults, min: 1, max: 6 },
                        { label: 'Children (2–11)', val: children, set: setChildren, min: 0, max: 4 },
                        { label: 'Infants (<2)', val: infants, set: setInfants, min: 0, max: 2 },
                      ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between py-1.5">
                          <span className="text-xs font-medium">{row.label}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => row.set(Math.max(row.min, row.val - 1))}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-sm font-bold"
                              aria-label={`Decrease ${row.label}`}
                            >
                              -
                            </button>
                            <span className="w-5 text-center text-sm font-semibold tabular-nums">
                              {row.val}
                            </span>
                            <button
                              type="button"
                              onClick={() => row.set(Math.min(row.max, row.val + 1))}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-sm font-bold"
                              aria-label={`Increase ${row.label}`}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      ))}
                      <div className="mt-3 border-t border-[var(--border)] pt-3">
                        <label htmlFor="cabin-select" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                          {t.cabin}
                        </label>
                        <select
                          id="cabin-select"
                          value={cabin}
                          onChange={(e) => setCabin(e.target.value as CabinClass)}
                          className="min-h-[38px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-2.5 text-xs font-semibold dark:bg-slate-900"
                        >
                          <option value="economy">Economy</option>
                          <option value="premium">Premium Economy</option>
                          <option value="business">Business Class</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPaxOpen(false)}
                        className="mt-3 min-h-[38px] w-full rounded-xl bg-[#0B1F3A] text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
                      >
                        Done
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {scope === 'international' && (
                <div className="flex items-center gap-2 rounded-xl bg-sky-50 px-3.5 py-2 text-xs font-medium text-[#0B1F3A] dark:bg-sky-950/40 dark:text-sky-200">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#1E9BFF]" />
                  <span>In USD with KSh estimate (1 USD ≈ KSh {fxRate})</span>
                </div>
              )}

              <button
                type="submit"
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B1F3A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#12315C] dark:bg-[#1E9BFF] dark:text-slate-950"
              >
                <Search className="h-4 w-4" />
                <span>{t.searchFlights}</span>
              </button>
            </form>

            {/* Natural-language Gemini Search Bar */}
            <form onSubmit={handleAiSearch} className="mt-4 border-t border-[var(--border)] pt-3.5">
              <label
                htmlFor="ai-nl-search"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#F5B301]" />
                <span>Natural-language search with Ask AERIQ</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="ai-nl-search"
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  placeholder={`Try: cheapest ${originAirport.city} to Kisumu Friday morning`}
                  className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={aiLoading || !aiQuery.trim()}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] bg-slate-100 px-4 text-xs font-semibold text-[#0B1F3A] transition hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  {aiLoading ? 'Parsing...' : 'Smart Find'}
                </button>
              </div>
            </form>
          </div>

          {/* Right 5 cols: Editorial Nairobi Dusk Card & Quick Jumps */}
          <div className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded-3xl bg-[#0B1F3A] shadow-lg lg:col-span-5">
            <img
              src="/images/hero-nairobi.jpg"
              alt="Aircraft climbing over Nairobi skyline at twilight toward Mount Kenya"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071324]/95 via-[#0B1F3A]/45 to-[#0B1F3A]/30" />

            <div className="relative z-10 flex items-center justify-between p-5 text-xs text-white/90">
              <span className="font-medium">
                {originAirport.iata} → {destAirport.iata}
              </span>
              <span className="font-mono-code tabular-nums">1 USD ≈ KSh {fxRate}</span>
            </div>

            <div className="relative z-10 space-y-2.5 p-5 text-white">
              <p className="text-xs font-semibold text-sky-200">Quick Kenyan & Global Jumps</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
                {[
                  { o: 'NBO', d: 'MBA', label: 'Nairobi → Mombasa', meta: '65 min · from KSh 5,900', sc: 'domestic' },
                  { o: 'WIL', d: 'NYK', label: 'Wilson → Nanyuki', meta: '40 min · Gateway to Meru', sc: 'domestic' },
                  { o: 'NBO', d: 'LHR', label: 'Nairobi → London', meta: '8h 45m · from $630', sc: 'international' },
                ].map((q) => (
                  <Link
                    key={`${q.o}-${q.d}`}
                    href={`/search?origin=${q.o}&dest=${q.d}&date=${date}&cabin=economy&adults=1&scope=${q.sc}`}
                    className="flex items-center justify-between rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 backdrop-blur-md transition hover:bg-white/20"
                  >
                    <div>
                      <div className="text-sm font-semibold">{q.label}</div>
                      <div className="text-xs text-slate-200">{q.meta}</div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#F5B301]" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Popular in Kenya Rail matching video */}
        <section className="mt-9">
          <div className="mb-3.5 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold sm:text-xl">{t.popularKenya}</h2>
              <p className="text-xs text-[var(--muted)]">{t.demoFaresNote}</p>
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#1E9BFF] hover:underline whitespace-nowrap"
            >
              <span>See all</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-6">
            {kenyaDestinations.map((destItem) => {
              const ap = airports.find((a) => a.iata === destItem.iata);
              const priceText = formatCardPrice(destItem.iata);
              return (
                <Link
                  key={destItem.iata}
                  href={`/explore/${destItem.iata}`}
                  className="group relative h-52 w-40 shrink-0 snap-start overflow-hidden rounded-2xl bg-slate-900 shadow-sm transition hover:ring-2 hover:ring-[#1E9BFF] md:w-auto"
                >
                  {destItem.imageUrl ? (
                    <img
                      src={destItem.imageUrl}
                      alt={`${ap?.city || destItem.iata} destination view`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <DestinationFallbackArt iata={destItem.iata} city={ap?.city || destItem.iata} />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/15" />
                  <span className="font-mono-code absolute left-3 top-3 rounded-lg bg-black/50 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
                    {destItem.iata}
                  </span>
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <p className="font-display text-base font-bold leading-tight">
                      {ap?.city || destItem.iata}
                    </p>
                    {priceText && (
                      <p className="mt-0.5 text-xs font-medium text-slate-200 tabular-nums">
                        From {priceText}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Fly Abroad Rail matching video */}
        <section className="mt-9">
          <div className="mb-3.5 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold sm:text-xl">{t.flyAbroad}</h2>
              <p className="text-xs text-[var(--muted)]">
                Direct & 1-stop international departures · 1 USD ≈ KSh {fxRate}
              </p>
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#1E9BFF] hover:underline whitespace-nowrap"
            >
              <span>Explore</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="-mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 lg:grid-cols-5">
            {abroadDestinations.map((destItem) => {
              const ap = airports.find((a) => a.iata === destItem.iata);
              const base = minFareByDest[destItem.iata];
              return (
                <Link
                  key={destItem.iata}
                  href={`/explore/${destItem.iata}`}
                  className="group relative h-44 w-56 shrink-0 snap-start overflow-hidden rounded-2xl bg-slate-900 shadow-sm transition hover:ring-2 hover:ring-[#1E9BFF] md:w-auto"
                >
                  {destItem.imageUrl ? (
                    <img
                      src={destItem.imageUrl}
                      alt={`${ap?.city || destItem.iata} skyline`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <DestinationFallbackArt iata={destItem.iata} city={ap?.city || destItem.iata} />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/10" />
                  {base && (
                    <span className="absolute left-3 top-3 rounded-lg bg-black/55 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm tabular-nums">
                      From {formatMoney(base.price, 'USD')}
                    </span>
                  )}
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <p className="font-display text-base font-bold leading-tight">
                      {ap?.city || destItem.iata}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-200">
                      {destItem.iata} · ≈ {base ? formatMoney(usdToKes(base.price, fxRate), 'KES') : ''}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Airline Partners + Travel in Style Promo matching video */}
        <section className="mt-9 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">{t.airlinePartners}</h2>
              <span className="text-xs font-medium text-[var(--muted)]">{airlines.length} airlines</span>
            </div>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
              {airlines.slice(0, 11).map((al) => (
                <div
                  key={al.code}
                  className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-slate-50/70 px-2 py-3 text-center dark:bg-slate-900"
                >
                  <AirlineLogo code={al.code} name={al.name} color={al.accentColor} size="sm" />
                  <span className="mt-1.5 line-clamp-1 text-[11px] font-medium text-[var(--text)]">
                    {al.name}
                  </span>
                </div>
              ))}
              <Link
                href="/explore"
                className="flex flex-col items-center justify-center rounded-2xl bg-[#0B1F3A] px-2 py-3 text-center text-white transition hover:bg-[#12315C]"
              >
                <span className="text-sm font-bold">+40</span>
                <span className="text-[11px] text-sky-200">more</span>
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#0B1F3A] to-[#12315C] p-6 text-white lg:col-span-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#F5B301]">
                <Plane className="h-4 w-4" />
                <span>AERIQ CABIN</span>
              </div>
              <h2 className="font-display mt-2.5 text-2xl font-bold [text-wrap:balance]">
                World-class comfort across Kenya & beyond
              </h2>
              <p className="mt-2 text-sm text-sky-100/90">{t.promoBody}</p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/explore"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5B301] px-5 py-2.5 text-sm font-semibold text-[#0B1F3A] transition active:scale-[0.98] hover:bg-amber-400"
              >
                <Globe2 className="h-4 w-4" />
                <span>3D Globe & Fleet</span>
              </Link>
              <Link
                href="/trips"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/25 px-4 py-2.5 text-sm font-medium text-white transition active:scale-[0.98] hover:bg-white/10"
              >
                <Calendar className="h-4 w-4" />
                <span>{t.navTrips}</span>
              </Link>
            </div>
          </div>
        </section>

        <footer className="mt-10 border-t border-[var(--border)] pt-6 text-xs text-[var(--muted)]">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <p>
              AERIQ Kenya · Base: Meru, Kenya · Support: +254 781 037 456 · mzeeraiji@gmail.com
            </p>
            <p className="tabular-nums">
              International fares shown in USD with KSh {fxRate}/$1 estimate · All times EAT (UTC+3)
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
