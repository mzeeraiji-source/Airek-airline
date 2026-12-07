'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Box, Clock, Grid } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { BookingStepper } from '@/components/booking/BookingStepper';
import { CabinSeatMap3D } from '@/components/three/CabinSeatMap3D';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { formatMoney } from '@/lib/money';
import type { SeatCell, SeatRow } from '@/lib/seatmap';
import type { AircraftType, Booking, Flight } from '@/lib/types';

export default function SeatMapPage() {
  const params = useParams<{ bookingId: string }>();
  const router = useRouter();
  const { showToast } = useAeriq();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [aircraft, setAircraft] = useState<AircraftType | null>(null);
  const [rows, setRows] = useState<SeatRow[]>([]);
  const [selectedCell, setSelectedCell] = useState<SeatCell | null>(null);
  const [holdExpiresAt, setHoldExpiresAt] = useState<string | null>(null);
  const [countdown, setCountdown] = useState('');
  const [loading, setLoading] = useState(true);
  const [holding, setHolding] = useState(false);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');

  const loadData = useCallback(async () => {
    try {
      const bkRes = await fetch(`/api/bookings/${params.bookingId}`);
      const bkJson = await bkRes.json();
      if (!bkJson.success) return;

      const bk: Booking = bkJson.data.booking;
      const fl: Flight = bkJson.data.flightDetails.flight;
      setBooking(bk);
      setFlight(fl);
      if (bk.holdExpiresAt) setHoldExpiresAt(bk.holdExpiresAt);

      const seatRes = await fetch(`/api/flights/${fl.id}/seats?bookingId=${bk.id}`);
      const seatJson = await seatRes.json();
      if (seatJson.success) {
        setAircraft(seatJson.data.aircraft);
        const seatRows: SeatRow[] = seatJson.data.rows;
        setRows(seatRows);
        const mine = seatRows.flatMap((r) => r.groups.flat()).find((c) => c.status === 'held_mine');
        if (mine) setSelectedCell(mine);
      }
    } finally {
      setLoading(false);
    }
  }, [params.bookingId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!holdExpiresAt) return;
    const tick = () => {
      const diff = new Date(holdExpiresAt).getTime() - Date.now();
      if (diff <= 0) {
        setCountdown('Expired');
        return;
      }
      const mins = Math.floor(diff / 60_000);
      const secs = Math.floor((diff % 60_000) / 1000);
      setCountdown(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [holdExpiresAt]);

  const handleSeatTap = async (cell: SeatCell) => {
    if (!booking || !flight || holding) return;
    if (cell.status === 'taken' || cell.status === 'held_other') {
      showToast(`Seat ${cell.code} is already taken.`, 'error');
      return;
    }

    setHolding(true);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/hold-seat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ flightId: flight.id, seat: cell.code }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast(
          json.code === 'SEAT_TAKEN' || json.code === 'SEAT_HELD'
            ? `Seat ${cell.code} was just taken. Pick another seat.`
            : json.error || 'Unable to hold seat',
          'error'
        );
        await loadData();
        return;
      }
      setHoldExpiresAt(json.data.expiresAt);
      setSelectedCell(cell);
      await loadData();
      showToast(`Seat ${cell.code} held for 10 minutes`, 'success');
    } catch {
      showToast('Network error holding seat.', 'error');
    } finally {
      setHolding(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 pb-28 pt-6 sm:px-6">
        <BookingStepper bookingId={params.bookingId} currentStep={2} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">Select Your Seat</h1>
            <p className="text-xs text-[var(--muted)]">
              {aircraft ? `${aircraft.name} · Layout ${aircraft.layout}` : 'Loading cabin layout...'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  viewMode === '2d'
                    ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
                <span>2D Map</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  viewMode === '3d'
                    ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                <span>3D Cabin</span>
              </button>
            </div>
            {holdExpiresAt && countdown && (
              <div className="flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                <Clock className="h-3.5 w-3.5" />
                <span className="tabular-nums">Hold expires in {countdown}</span>
              </div>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800" />
            <span>Available</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded bg-[#1E9BFF]" />
            <span>Selected</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded bg-[#F7D774]" />
            <span>Extra legroom</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded bg-[#D5DAE3] dark:bg-[#253A56]" />
            <span>Taken</span>
          </div>
        </div>

        {loading ? (
          <div className="mt-6 h-96 animate-pulse rounded-2xl bg-[var(--card)]" />
        ) : viewMode === '3d' && aircraft ? (
          <div className="mt-5">
            <CabinSeatMap3D
              rows={rows}
              aircraftName={aircraft.name}
              onSelectSeat={handleSeatTap}
            />
          </div>
        ) : (
          <div className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-6">
            <div className="mb-3 text-center text-xs font-bold tracking-[0.22em] text-[var(--muted)]">
              FRONT
            </div>

            {aircraft && (
              <div className="mb-2 flex items-center justify-center gap-4 text-[11px] font-bold text-[var(--muted)]">
                <span className="w-6" />
                <div className="flex items-center gap-4 sm:gap-6">
                  {aircraft.layout.split('-').map((cnt, gIdx) => {
                    const letters =
                      aircraft.layout === '2-2'
                        ? ['A', 'B', 'C', 'D']
                        : aircraft.layout === '3-3-3'
                          ? ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J']
                          : ['A', 'B', 'C', 'D', 'E', 'F'];
                    const start = aircraft.layout
                      .split('-')
                      .slice(0, gIdx)
                      .reduce((s, x) => s + Number(x), 0);
                    return (
                      <div key={gIdx} className="flex items-center gap-1.5">
                        {letters.slice(start, start + Number(cnt)).map((ltr) => (
                          <span key={ltr} className="w-10 text-center sm:w-11">
                            {ltr}
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
                <span className="w-6" />
              </div>
            )}

            <div className="space-y-2 overflow-x-auto">
              {rows.map((row) => (
                <div key={row.row} className="flex flex-col items-center">
                  {row.exitRow && (
                    <div className="mb-1 text-[10px] font-semibold tracking-wider text-amber-600 dark:text-amber-400">
                      EXIT ROW · EXTRA LEGROOM
                    </div>
                  )}
                  <div className="flex items-center justify-center gap-4">
                    <span className="font-mono-code w-6 text-right text-xs text-[var(--muted)] tabular-nums">
                      {row.row}
                    </span>

                    <div className="flex items-center gap-4 sm:gap-6">
                      {row.groups.map((group, gIdx) => (
                        <div key={gIdx} className="flex items-center gap-1.5">
                          {group.map((cell) => {
                            const isMine = cell.status === 'held_mine';
                            const isTaken = cell.status === 'taken' || cell.status === 'held_other';
                            return (
                              <button
                                key={cell.code}
                                type="button"
                                data-status={cell.status}
                                disabled={isTaken || holding}
                                onClick={() => handleSeatTap(cell)}
                                aria-label={`Seat ${cell.code}, ${cell.position}, ${
                                  isTaken
                                    ? 'Taken'
                                    : cell.price > 0
                                      ? formatMoney(cell.price, cell.currency)
                                      : 'Free'
                                }`}
                                className={`font-mono-code flex h-10 w-10 items-center justify-center rounded-lg text-[11px] font-semibold transition sm:h-11 sm:w-11 ${
                                  isMine
                                    ? 'bg-[#1E9BFF] text-white shadow-sm ring-2 ring-[#1E9BFF]/40'
                                    : isTaken
                                      ? 'cursor-not-allowed bg-[#D5DAE3] text-slate-400 dark:bg-[#253A56] dark:text-slate-500'
                                      : cell.extraLegroom
                                        ? 'border border-amber-400 bg-[#F7D774] text-slate-900 hover:brightness-95'
                                        : 'border border-slate-300 bg-white text-slate-800 hover:border-[#1E9BFF] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100'
                                }`}
                              >
                                {isTaken ? '×' : cell.code}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>

                    <span className="font-mono-code w-6 text-left text-xs text-[var(--muted)] tabular-nums">
                      {row.row}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Sticky Footer */}
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border)] bg-[var(--card)]/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
            <div className="text-xs sm:text-sm">
              {selectedCell ? (
                <span className="font-semibold">
                  Your seat: {selectedCell.code} · {selectedCell.position} ·{' '}
                  {booking?.cabin === 'business' || selectedCell.price === 0
                    ? 'Free'
                    : formatMoney(selectedCell.price, selectedCell.currency)}
                </span>
              ) : (
                <span className="text-[var(--muted)]">Tap any available seat or skip</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => router.push(`/book/${params.bookingId}/payment`)}
              className="min-h-[46px] rounded-xl bg-[#0B1F3A] px-6 text-sm font-semibold text-white transition hover:bg-[#12315C] dark:bg-[#1E9BFF] dark:text-slate-950 whitespace-nowrap"
            >
              Continue to payment
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
