'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Calendar, PlaneTakeoff, Ticket } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { AirlineLogo } from '@/components/brand/AirlineLogo';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { getCopy } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { calculateCancellationRefund } from '@/lib/pricing';
import type { Airline, Airport, Booking, Flight } from '@/lib/types';

interface TripItem {
  booking: Booking;
  flightDetails: {
    flight: Flight;
    airline: Airline;
    origin: Airport;
    dest: Airport;
  } | null;
}

function getDepartureCountdown(depIso: string): string {
  const diff = new Date(depIso).getTime() - Date.now();
  if (diff <= 0) return 'Departed';
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  return days > 0 ? `Departs in ${days}d ${hours}h` : `Departs in ${hours}h`;
}

export default function TripsPage() {
  const { profile, lang, showToast } = useAeriq();
  const t = getCopy(lang);

  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs] = useState(() => Date.now());
  const [cancelTarget, setCancelTarget] = useState<TripItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchTrips = useCallback(async () => {
    try {
      const res = await fetch('/api/bookings', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setTrips(json.data.bookings);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!profile) {
      queueMicrotask(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }
    fetch('/api/bookings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (active && json.success) {
          setTrips(json.data.bookings);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile]);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/bookings/${cancelTarget.booking.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!json.success) {
        showToast(json.error || 'Could not cancel booking', 'error');
        return;
      }
      showToast(
        `Booking cancelled. Refund: ${formatMoney(json.data.refundAmount, cancelTarget.booking.currency)}`,
        'success'
      );
      setCancelTarget(null);
      await fetchTrips();
    } finally {
      setCancelling(false);
    }
  };

  const filtered = trips.filter((item) => {
    const depMs = item.flightDetails ? new Date(item.flightDetails.flight.depAt).getTime() : 0;
    const isPastOrClosed =
      item.booking.status === 'cancelled' ||
      item.booking.status === 'expired' ||
      depMs < nowMs;
    return tab === 'upcoming' ? !isPastOrClosed : isPastOrClosed;
  });

  const refundPreview = cancelTarget?.flightDetails
    ? calculateCancellationRefund({
        total: cancelTarget.booking.total,
        hoursToDeparture:
          (new Date(cancelTarget.flightDetails.flight.depAt).getTime() - nowMs) / 3_600_000,
      })
    : null;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">{t.navTrips}</h1>
            <p className="text-xs text-[var(--muted)]">
              Manage boarding passes, flight countdowns, and rule-based cancellations.
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTab('upcoming')}
              className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold transition ${
                tab === 'upcoming'
                  ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.upcoming}
            </button>
            <button
              type="button"
              onClick={() => setTab('past')}
              className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold transition ${
                tab === 'past'
                  ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.past}
            </button>
          </div>
        </div>

        {!profile ? (
          <div className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center">
            <PlaneTakeoff className="mx-auto h-10 w-10 text-[#1E9BFF]" />
            <h2 className="mt-3 text-lg font-bold">Sign in to view your trips</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Your M-Pesa receipts, boarding passes, and upcoming Kenyan or international flights live here.
            </p>
            <Link
              href="/sign-in?next=/trips"
              className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-[#0B1F3A] px-6 text-sm font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              {t.signIn}
            </Link>
          </div>
        ) : loading ? (
          <div className="mt-6 space-y-3">
            <div className="h-32 animate-pulse rounded-2xl bg-[var(--card)]" />
            <div className="h-32 animate-pulse rounded-2xl bg-[var(--card)]" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center">
            <Calendar className="mx-auto h-9 w-9 text-[var(--muted)]" />
            <p className="mt-3 text-base font-semibold">
              {tab === 'upcoming' ? 'No upcoming flights yet' : 'No past or cancelled trips'}
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#0B1F3A] px-5 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              Search flights
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {filtered.map((item) => {
              const { booking, flightDetails } = item;
              if (!flightDetails) return null;
              const { flight, airline, origin, dest } = flightDetails;
              const depStr = new Date(flight.depAt).toLocaleString('en-KE', {
                timeZone: origin.tz,
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              });

              return (
                <div
                  key={booking.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <AirlineLogo code={airline.code} name={airline.name} color={airline.accentColor} />
                      <div>
                        <p className="font-display text-lg font-bold">
                          {origin.city} ({flight.origin}) → {dest.city} ({flight.dest})
                        </p>
                        <p className="font-mono-code text-xs text-[var(--muted)]">
                          PNR {booking.pnr} · {flight.flightNo} · {depStr}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-xs font-bold uppercase ${
                          booking.status === 'ticketed'
                            ? 'text-[#16A34A]'
                            : booking.status === 'cancelled'
                              ? 'text-red-600'
                              : 'text-amber-600'
                        }`}
                      >
                        {booking.status}
                      </span>
                      {booking.status === 'ticketed' && (
                        <p className="text-xs text-[var(--muted)]">
                          {getDepartureCountdown(flight.depAt)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                    <span className="text-sm font-bold tabular-nums">
                      {formatMoney(booking.total, booking.currency)}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {booking.status === 'ticketed' && (
                        <>
                          <Link
                            href={`/trips/${booking.pnr}`}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-4 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
                          >
                            <Ticket className="h-3.5 w-3.5" />
                            <span>Boarding pass</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => setCancelTarget(item)}
                            className="inline-flex min-h-[42px] items-center rounded-xl border border-red-200 px-4 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/30"
                          >
                            {t.cancelBooking}
                          </button>
                        </>
                      )}
                      {(booking.status === 'draft' || booking.status === 'held' || booking.status === 'pending_payment') && (
                        <Link
                          href={`/book/${booking.id}/payment`}
                          className="inline-flex min-h-[42px] items-center rounded-xl bg-[#F5B301] px-4 text-xs font-semibold text-[#0B1F3A]"
                        >
                          Resume checkout
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cancel Modal */}
      {cancelTarget && refundPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm booking cancellation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              <h2 className="font-display text-lg font-bold">
                Cancel Booking {cancelTarget.booking.pnr}?
              </h2>
            </div>
            <p className="mt-2 text-xs text-[var(--muted)]">{refundPreview.policyLabel}</p>
            <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-900">
              <div className="flex justify-between">
                <span>Original total</span>
                <span className="tabular-nums font-medium">
                  {formatMoney(cancelTarget.booking.total, cancelTarget.booking.currency)}
                </span>
              </div>
              <div className="mt-2 flex justify-between font-bold text-[#16A34A]">
                <span>Estimated refund ({refundPreview.refundPercent}%)</span>
                <span className="tabular-nums">
                  {formatMoney(refundPreview.refundAmount, cancelTarget.booking.currency)}
                </span>
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] text-xs font-semibold"
              >
                Keep flight
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={confirmCancel}
                className="min-h-[44px] flex-1 rounded-xl bg-red-600 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {cancelling ? 'Cancelling...' : 'Confirm cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
