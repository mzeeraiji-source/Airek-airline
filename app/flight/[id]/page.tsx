'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Briefcase,
  Check,
  Coffee,
  Plane,
  RefreshCw,
  Shield,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { AirlineLogo } from '@/components/brand/AirlineLogo';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { getCopy } from '@/lib/i18n';
import { formatMoney, usdToKes } from '@/lib/money';
import { calculateTaxes } from '@/lib/pricing';
import type {
  Addon,
  AircraftType,
  Airline,
  Airport,
  CabinClass,
  Destination,
  Fare,
  Flight,
} from '@/lib/types';

interface FlightDetailPayload {
  flight: Flight;
  fares: Fare[];
  airline: Airline;
  origin: Airport;
  dest: Airport;
  destination: Destination | null;
  aircraft: AircraftType;
  addons: Addon[];
  fxRate: number;
}

function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function FlightDetailContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { profile, lang, refreshSession, showToast } = useAeriq();
  const t = getCopy(lang);

  const initialCabin = (searchParams.get('cabin') || 'economy') as CabinClass;
  const adults = parseInt(searchParams.get('adults') || '1', 10);
  const children = parseInt(searchParams.get('children') || '0', 10);
  const infants = parseInt(searchParams.get('infants') || '0', 10);

  const [data, setData] = useState<FlightDetailPayload | null>(null);
  const [selectedCabin, setSelectedCabin] = useState<CabinClass>(initialCabin);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch(`/api/flights/${params.id}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setData(json.data);
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <div className="h-44 animate-pulse rounded-3xl bg-[var(--card)]" />
        <div className="h-64 animate-pulse rounded-2xl bg-[var(--card)]" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <p className="text-lg font-semibold">Flight not found</p>
        <Link href="/" className="mt-4 inline-block text-sm font-semibold text-[#1E9BFF]">
          Return to Home
        </Link>
      </div>
    );
  }

  const { flight, fares, airline, origin, dest, destination, aircraft, addons, fxRate } = data;
  const activeFare = fares.find((f) => f.cabin === selectedCabin) ?? fares[0];
  const paxMultiplier = adults + children * 0.75 + infants * 0.15;
  const subtotal = Math.round(activeFare.price * paxMultiplier);
  const taxes = calculateTaxes(subtotal, flight.scope);
  const addonsTotal = addons
    .filter((a) => selectedAddons.includes(a.code))
    .reduce((sum, a) => sum + (activeFare.currency === 'KES' ? a.priceKes : a.priceUsd), 0);
  const total = subtotal + taxes + addonsTotal;

  const toggleAddon = (code: string) => {
    setSelectedAddons((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleContinue = async () => {
    setSubmitting(true);
    try {
      if (!profile) {
        const authRes = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'demo_user' }),
        });
        if (authRes.ok) {
          await refreshSession();
        } else {
          router.push(`/sign-in?next=/flight/${flight.id}`);
          return;
        }
      }

      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flightId: flight.id,
          cabin: selectedCabin,
          adults,
          children,
          infants,
          addonCodes: selectedAddons,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast(json.error || 'Could not start booking', 'error');
        return;
      }
      router.push(`/book/${json.data.booking.id}/passengers`);
    } catch {
      showToast('Network error starting booking', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const depTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: origin.tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(flight.depAt));

  const arrTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: dest.tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(flight.arrAt));

  const depDay = new Intl.DateTimeFormat('en-KE', {
    timeZone: origin.tz,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(flight.depAt));

  const heroImage = destination?.imageUrl || '/images/hero-nairobi.jpg';
  const totalPax = adults + children + infants;

  return (
    <div className="pb-28">
      {/* Destination Hero Header Image matching video */}
      <div className="relative h-52 w-full overflow-hidden bg-[#0B1F3A] sm:h-60">
        <img
          src={heroImage}
          alt={`${dest.city} destination`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A] via-[#0B1F3A]/45 to-black/25" />

        <div className="mx-auto flex h-full max-w-4xl flex-col justify-between px-4 pb-10 pt-4 sm:px-6">
          <Link
            href={`/search?origin=${flight.origin}&dest=${flight.dest}`}
            aria-label="Back to results"
            className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition hover:bg-black/55"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <div className="relative z-10 text-white">
            <h1 className="font-display text-2xl font-bold sm:text-3xl">{dest.city}</h1>
            <p className="text-xs text-sky-100/90 sm:text-sm">
              {dest.name} ({dest.iata}) · {depDay}
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        {/* Overlapping Itinerary Card */}
        <section className="relative z-10 -mt-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AirlineLogo code={airline.code} name={airline.name} color={airline.accentColor} />
              <div>
                <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">{airline.name}</p>
                <p className="font-mono-code text-xs text-[var(--muted)]">
                  {flight.flightNo} · {aircraft.name}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-[#0B1F3A] dark:bg-slate-800 dark:text-sky-200">
              {flight.stops === 0 ? 'Nonstop' : `1 stop via ${flight.via}`}
            </span>
          </div>

          <div className="mt-4 flex items-center justify-between gap-4 border-t border-[var(--border)] pt-4">
            <div>
              <p className="font-mono-code text-2xl font-bold tabular-nums">{depTime}</p>
              <p className="text-xs font-medium text-[var(--muted)]">
                {origin.iata} · Terminal {flight.terminalDep}
              </p>
            </div>
            <div className="flex flex-1 flex-col items-center">
              <span className="text-xs text-[var(--muted)]">{formatDuration(flight.durationMin)}</span>
              <div className="my-1.5 flex w-full items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                <span className="h-px flex-1 bg-[var(--border)]" />
                <Plane className="h-3.5 w-3.5 text-[#1E9BFF]" />
                <span className="h-px flex-1 bg-[var(--border)]" />
                <span className="h-1.5 w-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
              </div>
              <span className="text-[11px] font-medium text-[#1E9BFF]">{depDay}</span>
            </div>
            <div className="text-right">
              <p className="font-mono-code text-2xl font-bold tabular-nums">{arrTime}</p>
              <p className="text-xs font-medium text-[var(--muted)]">
                {dest.iata} · Terminal {flight.terminalArr}
              </p>
            </div>
          </div>
        </section>

        {/* Choose Your Fare */}
        <section className="mt-6">
          <h2 className="font-display text-base font-bold sm:text-lg">Choose your fare</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {fares.map((fare) => {
              const selected = fare.cabin === selectedCabin;
              return (
                <button
                  key={fare.id}
                  type="button"
                  onClick={() => setSelectedCabin(fare.cabin)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                    selected
                      ? 'border-[#1E9BFF] bg-[#1E9BFF]/5 ring-2 ring-[#1E9BFF]/30'
                      : 'border-[var(--border)] bg-[var(--card)] hover:border-[#1E9BFF]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold capitalize">{fare.cabin}</span>
                      {selected && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1E9BFF] text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xl font-extrabold tabular-nums text-[#0B1F3A] dark:text-white">
                      {formatMoney(fare.price, fare.currency)}
                    </p>
                    {fare.currency === 'USD' && (
                      <p className="text-xs tabular-nums text-[var(--muted)]">
                        ≈ {formatMoney(usdToKes(fare.price, fxRate), 'KES')}
                      </p>
                    )}
                  </div>
                  <p className="mt-3 text-xs text-[var(--muted)]">
                    {fare.seatsLeft} seats left · {fare.includes.checkedBagKg} kg checked
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* What's Included with Icon Circles matching video */}
        <section className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <h2 className="font-display text-base font-bold">{t.whatsIncluded}</h2>
          <div className="mt-3.5 grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#1E9BFF] dark:bg-sky-950/40">
                <Briefcase className="h-4 w-4" />
              </span>
              <div>
                <p className="font-semibold text-[var(--text)]">
                  {activeFare.includes.checkedBagKg} kg checked bag
                </p>
                <p className="text-[var(--muted)]">{activeFare.includes.cabinBagKg} kg cabin bag included</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[#F5B301] dark:bg-amber-950/40">
                <Coffee className="h-4 w-4" />
              </span>
              <div>
                <p className="font-semibold text-[var(--text)]">Meals & drinks</p>
                <p className="text-[var(--muted)]">
                  {activeFare.includes.meal}
                  {activeFare.includes.lounge ? ' · Lounge access' : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/40">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <p className="font-semibold text-[var(--text)]">Seat selection</p>
                <p className="text-[var(--muted)]">{activeFare.includes.seatSelection}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300">
                <RefreshCw className="h-4 w-4" />
              </span>
              <div>
                <p className="font-semibold text-[var(--text)]">Changes & protection</p>
                <p className="text-[var(--muted)]">{activeFare.includes.changes}</p>
              </div>
            </div>
          </div>
          <p className="mt-3 flex items-center gap-1.5 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
            <Shield className="h-3.5 w-3.5 text-[#1E9BFF]" />
            <span>{activeFare.includes.refund}</span>
          </p>
        </section>

        {/* Add-ons with Toggle Switches matching video */}
        <section className="mt-6">
          <h2 className="font-display text-base font-bold sm:text-lg">{t.optionalAddons}</h2>
          <div className="mt-3 space-y-2.5">
            {addons.map((addon) => {
              const active = selectedAddons.includes(addon.code);
              const price = activeFare.currency === 'KES' ? addon.priceKes : addon.priceUsd;
              return (
                <button
                  key={addon.id}
                  type="button"
                  role="switch"
                  aria-checked={active}
                  onClick={() => toggleAddon(addon.code)}
                  className={`flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition ${
                    active
                      ? 'border-[#1E9BFF] bg-[#1E9BFF]/5'
                      : 'border-[var(--border)] bg-[var(--card)] hover:border-[#1E9BFF]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                      {addon.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--muted)]">{addon.description}</p>
                    <p className="mt-1 text-xs font-bold tabular-nums text-[#1E9BFF]">
                      +{formatMoney(price, activeFare.currency)}
                    </p>
                  </div>

                  {/* iOS-style toggle switch matching video */}
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      active ? 'bg-[#1E9BFF]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                        active ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Sticky Footer CTA matching video */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border)] bg-[var(--card)]/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[var(--muted)]">
              Total ({totalPax} {totalPax === 1 ? 'Adult' : 'Pax'}) · taxes incl.
            </p>
            <p className="text-xl font-extrabold tabular-nums text-[#0B1F3A] dark:text-white">
              {formatMoney(total, activeFare.currency)}
              {activeFare.currency === 'USD' && (
                <span className="ml-2 text-xs font-normal text-[var(--muted)]">
                  (≈ {formatMoney(usdToKes(total, fxRate), 'KES')})
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleContinue}
            className="min-h-[48px] rounded-2xl bg-[#1E9BFF] px-7 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-600 disabled:opacity-50 whitespace-nowrap"
          >
            {submitting ? 'Creating booking...' : t.continue}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function FlightDetailPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-8 text-center text-sm">Loading fare details...</div>}>
        <FlightDetailContent />
      </Suspense>
    </AppShell>
  );
}
