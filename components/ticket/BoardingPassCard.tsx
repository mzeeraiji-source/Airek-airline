'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CalendarPlus, Download, MessageCircle, Navigation, Plane } from 'lucide-react';
import { AirlineLogo } from '@/components/brand/AirlineLogo';
import { generateBarcodeBars } from '@/lib/barcode';
import { buildWhatsAppTicketUrl } from '@/lib/pnr';
import type { Airline, Airport, Booking, Flight } from '@/lib/types';

interface BoardingPassCardProps {
  booking: Booking;
  flight: Flight;
  airline: Airline;
  origin: Airport;
  dest: Airport;
}

export function BoardingPassCard({
  booking,
  flight,
  airline,
  origin,
  dest,
}: BoardingPassCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const primaryPax = booking.passengers[0];
  const paxName = primaryPax
    ? `${primaryPax.firstName[0] || ''}. ${primaryPax.lastName}`.toUpperCase()
    : booking.contactEmail;
  const fullPaxName = primaryPax
    ? `${primaryPax.title} ${primaryPax.firstName} ${primaryPax.lastName}`
    : booking.contactEmail;
  const seat = primaryPax?.seat || 'GATE';
  const depDate = new Date(flight.depAt);
  const boardingDate = new Date(depDate.getTime() - 35 * 60_000);

  const depTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: origin.tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(depDate);

  const arrTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: dest.tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(flight.arrAt));

  const boardingTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: origin.tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(boardingDate);

  const shortDate = new Intl.DateTimeFormat('en-KE', {
    timeZone: origin.tz,
    day: 'numeric',
    month: 'short',
  }).format(depDate);

  useEffect(() => {
    const payload = `AERIQ|${booking.pnr}|${flight.flightNo}|${flight.origin}-${flight.dest}|${seat}|${fullPaxName}`;
    QRCode.toDataURL(payload, { width: 120, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => undefined);
  }, [booking.pnr, flight.flightNo, flight.origin, flight.dest, seat, fullPaxName]);

  const { bars, totalWidth } = generateBarcodeBars(`${booking.pnr}-${flight.flightNo}-${seat}`);
  const waUrl = buildWhatsAppTicketUrl({ booking, flight, airline });

  return (
    <div className="space-y-4">
      {/* Crisp Boarding Pass Card with Semi-Circular Ticket Cutouts matching video */}
      <div className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)] shadow-md">
        <div className="px-6 pb-5 pt-6">
          {/* Top Airline Row + AERIQ mini mark */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AirlineLogo code={airline.code} name={airline.name} color={airline.accentColor} />
              <div>
                <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">{airline.name}</p>
                <p className="font-mono-code text-xs text-[var(--muted)]">{flight.flightNo}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 dark:bg-slate-800">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#0B1F3A] text-white">
                <Navigation className="h-3 w-3 fill-white" />
              </span>
              <span className="font-display text-xs font-extrabold tracking-wider text-[#0B1F3A] dark:text-white">
                AERIQ
              </span>
            </div>
          </div>

          {/* Big Route Display */}
          <div className="mt-6 flex items-center justify-between gap-4">
            <div>
              <p className="font-mono-code text-3xl font-extrabold tracking-tight text-[#0B1F3A] dark:text-white">
                {flight.origin}
              </p>
              <p className="text-xs text-[var(--muted)]">{origin.city}</p>
              <p className="font-mono-code mt-1 text-sm font-semibold tabular-nums">{depTime}</p>
            </div>

            <div className="flex flex-1 items-center gap-2 text-slate-300 dark:text-slate-600">
              <span className="h-px flex-1 border-t border-dashed border-current" />
              <Plane className="h-4 w-4 text-[#1E9BFF]" />
              <span className="h-px flex-1 border-t border-dashed border-current" />
            </div>

            <div className="text-right">
              <p className="font-mono-code text-3xl font-extrabold tracking-tight text-[#0B1F3A] dark:text-white">
                {flight.dest}
              </p>
              <p className="text-xs text-[var(--muted)]">{dest.city}</p>
              <p className="font-mono-code mt-1 text-sm font-semibold tabular-nums">{arrTime}</p>
            </div>
          </div>
        </div>

        {/* Perforated Divider with Semi-Circle Notches */}
        <div className="relative flex items-center px-6">
          <span
            aria-hidden="true"
            className="absolute -left-3 h-6 w-6 rounded-full border border-[var(--border)] bg-[var(--bg)]"
          />
          <div className="w-full border-t border-dashed border-[var(--border)]" />
          <span
            aria-hidden="true"
            className="absolute -right-3 h-6 w-6 rounded-full border border-[var(--border)] bg-[var(--bg)]"
          />
        </div>

        <div className="px-6 pb-6 pt-5">
          {/* 3-col x 3-row Boarding Metadata Grid matching video */}
          <div className="grid grid-cols-3 gap-x-4 gap-y-4 text-xs">
            <div>
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--muted)]">
                PASSENGER
              </span>
              <span className="mt-0.5 block truncate font-bold text-[#0B1F3A] dark:text-white">
                {paxName}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--muted)]">
                FLIGHT
              </span>
              <span className="font-mono-code mt-0.5 block font-bold">{flight.flightNo}</span>
            </div>
            <div className="text-right">
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--muted)]">
                DATE
              </span>
              <span className="mt-0.5 block font-bold">{shortDate}</span>
            </div>

            <div>
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--muted)]">
                BOARDING
              </span>
              <span className="font-mono-code mt-0.5 block font-bold tabular-nums">
                {boardingTime}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--muted)]">
                GATE
              </span>
              <span className="font-mono-code mt-0.5 block font-bold">{flight.gate}</span>
            </div>
            <div className="text-right">
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--muted)]">
                SEAT
              </span>
              <span className="font-mono-code mt-0.5 block font-bold text-[#1E9BFF]">{seat}</span>
            </div>

            <div>
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--muted)]">
                CLASS
              </span>
              <span className="mt-0.5 block font-bold capitalize">{booking.cabin}</span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--muted)]">
                TERMINAL
              </span>
              <span className="font-mono-code mt-0.5 block font-bold">{flight.terminalDep}</span>
            </div>
            <div className="text-right">
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--muted)]">
                BAGGAGE
              </span>
              <span className="mt-0.5 block font-bold">{flight.bagKg} kg bag</span>
            </div>
          </div>

          {/* Barcode & QR Strip */}
          <div className="mt-5 flex flex-col items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4 sm:flex-row dark:bg-slate-900">
            <div className="flex w-full flex-1 flex-col items-center sm:items-start">
              <svg
                viewBox={`0 0 ${totalWidth} 48`}
                className="h-12 w-full max-w-xs text-slate-900 dark:text-white"
                role="img"
                aria-label={`Boarding barcode ${booking.pnr}`}
              >
                {bars.map((b, i) => (
                  <rect key={i} x={b.x} y={0} width={b.width} height={48} fill="currentColor" />
                ))}
              </svg>
              <p className="font-mono-code mt-1.5 text-[11px] tracking-widest text-[var(--muted)]">
                {booking.pnr} {flight.origin} {flight.dest} {seat}
              </p>
            </div>

            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR boarding pass ${booking.pnr}`}
                className="h-20 w-20 rounded-xl bg-white p-1"
              />
            )}
          </div>
        </div>
      </div>

      {/* Bottom Action Buttons matching video */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <a
          href={`/api/tickets/${booking.pnr}/pdf`}
          download={`AERIQ-${booking.pnr}.pdf`}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#0B1F3A] px-4 text-xs font-semibold text-white transition hover:bg-[#12315C] dark:bg-[#1E9BFF] dark:text-slate-950"
        >
          <Download className="h-4 w-4" />
          <span>Download PDF</span>
        </a>

        <a
          href={`/api/tickets/${booking.pnr}/ics`}
          download={`AERIQ-${booking.pnr}.ics`}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 text-xs font-semibold transition hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <CalendarPlus className="h-4 w-4" />
          <span>Add to calendar</span>
        </a>

        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 text-xs font-semibold text-[#16A34A] transition hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
        >
          <MessageCircle className="h-4 w-4" />
          <span>Share ticket</span>
        </a>
      </div>
    </div>
  );
}
