'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { BoardingPassCard } from '@/components/ticket/BoardingPassCard';
import type { Airline, Airport, Booking, Flight } from '@/lib/types';

export default function TripTicketPage() {
  const params = useParams<{ pnr: string }>();
  const [data, setData] = useState<{
    booking: Booking;
    flightDetails: { flight: Flight; airline: Airline; origin: Airport; dest: Airport };
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/bookings/${params.pnr}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setData(json.data);
      })
      .finally(() => setLoading(false));
  }, [params.pnr]);

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <Link
          href="/trips"
          className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Trips</span>
        </Link>

        <div className="mt-4">
          {loading ? (
            <div className="h-96 animate-pulse rounded-3xl bg-[var(--card)]" />
          ) : !data ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center">
              <p className="font-semibold">Ticket {params.pnr} not found or sign in required.</p>
            </div>
          ) : (
            <BoardingPassCard
              booking={data.booking}
              flight={data.flightDetails.flight}
              airline={data.flightDetails.airline}
              origin={data.flightDetails.origin}
              dest={data.flightDetails.dest}
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}
