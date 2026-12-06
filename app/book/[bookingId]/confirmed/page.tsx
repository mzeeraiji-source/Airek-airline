'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion } from 'motion/react';
import { CheckCircle2, Mail } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { BoardingPassCard } from '@/components/ticket/BoardingPassCard';
import type { Airline, Airport, Booking, Flight } from '@/lib/types';

export default function BookingConfirmedPage() {
  const params = useParams<{ bookingId: string }>();
  const [data, setData] = useState<{
    booking: Booking;
    flightDetails: { flight: Flight; airline: Airline; origin: Airport; dest: Airport };
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/bookings/${params.bookingId}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setData(json.data);
      })
      .finally(() => setLoading(false));
  }, [params.bookingId]);

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        {loading ? (
          <div className="h-96 animate-pulse rounded-3xl bg-[var(--card)]" />
        ) : !data ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center">
            <p className="font-semibold">Booking not found</p>
            <Link href="/trips" className="mt-3 inline-block text-sm font-semibold text-[#1E9BFF]">
              Go to My Trips
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              className="py-2 text-center"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#16A34A] dark:bg-emerald-950/50">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h1 className="font-display mt-3 text-2xl font-bold text-[#0B1F3A] dark:text-white">
                You’re all set, {data.booking.passengers[0]?.firstName || 'Traveler'}!
              </h1>
              <p className="mt-1.5 flex items-center justify-center gap-1.5 text-xs text-[var(--muted)]">
                <Mail className="h-3.5 w-3.5" />
                <span>
                  Booking ref{' '}
                  <strong className="font-mono-code font-bold text-[#1E9BFF]">
                    {data.booking.pnr}
                  </strong>{' '}
                  · e-ticket sent to {data.booking.contactEmail}
                </span>
              </p>
            </motion.div>

            <BoardingPassCard
              booking={data.booking}
              flight={data.flightDetails.flight}
              airline={data.flightDetails.airline}
              origin={data.flightDetails.origin}
              dest={data.flightDetails.dest}
            />

            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/trips"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] bg-[var(--card)] px-5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                View in My Trips
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0B1F3A] px-5 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
              >
                Book another flight
              </Link>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
