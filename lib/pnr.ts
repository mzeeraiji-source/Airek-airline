/**
 * PNR generator, .ics calendar invite builder, WhatsApp share link builder, and pure-TS PDF ticket builder.
 */

import type { Airport, Airline, Booking, Flight } from './types';
import { formatMoney } from './money';

const PNR_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generatePnr(existing: Set<string> = new Set()): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += PNR_ALPHABET[Math.floor(Math.random() * PNR_ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `AQ${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function toIcsUtc(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildFlightIcs(params: {
  booking: Booking;
  flight: Flight;
  airline: Airline;
  origin: Airport;
  dest: Airport;
}): string {
  const { booking, flight, airline, origin, dest } = params;
  const paxNames = booking.passengers.map((p) => `${p.firstName} ${p.lastName}`).join(', ');
  const seats = booking.passengers.map((p) => p.seat || 'Assigned at check-in').join(', ');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AERIQ Kenya//Flight Booking//EN',
    'BEGIN:VEVENT',
    `UID:${booking.pnr}-${flight.flightNo}@aeriq.ke`,
    `DTSTAMP:${toIcsUtc(new Date().toISOString())}`,
    `DTSTART:${toIcsUtc(flight.depAt)}`,
    `DTEND:${toIcsUtc(flight.arrAt)}`,
    `SUMMARY:${flight.origin} to ${flight.dest} · ${airline.name} ${flight.flightNo} (${booking.pnr})`,
    `LOCATION:${origin.name} (${origin.iata}) Terminal ${flight.terminalDep} -> ${dest.name} (${dest.iata})`,
    `DESCRIPTION:AERIQ Kenya E-Ticket\\nPNR: ${booking.pnr}\\nPassengers: ${paxNames}\\nSeat(s): ${seats}\\nGate: ${flight.gate}\\nSupport: +254781037456`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function buildWhatsAppTicketUrl(params: {
  booking: Booking;
  flight: Flight;
  airline: Airline;
  supportNumber?: string;
}): string {
  const { booking, flight, airline } = params;
  const depDate = new Date(flight.depAt).toLocaleString('en-KE', {
    timeZone: 'Africa/Nairobi',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const seats = booking.passengers.map((p) => p.seat || 'TBD').join(', ');
  const msg = [
    `AERIQ Kenya Boarding Pass`,
    `PNR: ${booking.pnr}`,
    `Flight: ${airline.name} ${flight.flightNo}`,
    `Route: ${flight.origin} -> ${flight.dest}`,
    `Departure (EAT): ${depDate}`,
    `Seat(s): ${seats} | Terminal ${flight.terminalDep} | Gate ${flight.gate}`,
    `Total Paid: ${formatMoney(booking.total, booking.currency)}`,
  ].join('\n');

  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Generates a valid single-page PDF 1.4 e-ticket document without native dependencies.
 */
export function buildBoardingPassPdf(params: {
  booking: Booking;
  flight: Flight;
  airline: Airline;
  origin: Airport;
  dest: Airport;
}): Buffer {
  const { booking, flight, airline, origin, dest } = params;
  const depStr = new Date(flight.depAt).toLocaleString('en-KE', {
    timeZone: 'Africa/Nairobi',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const arrStr = new Date(flight.arrAt).toLocaleString('en-KE', {
    timeZone: 'Africa/Nairobi',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const lines = [
    'AERIQ KENYA - ELECTRONIC BOARDING PASS & RECEIPT',
    `Booking Reference (PNR): ${booking.pnr}   |   Status: ${booking.status.toUpperCase()}`,
    `----------------------------------------------------------------`,
    `Route: ${origin.city} (${origin.iata}) -> ${dest.city} (${dest.iata})`,
    `Airline: ${airline.name}   |   Flight: ${flight.flightNo}`,
    `Departure (EAT): ${depStr}   |   Terminal: ${flight.terminalDep}   |   Gate: ${flight.gate}`,
    `Arrival (EAT):   ${arrStr}   |   Terminal: ${flight.terminalArr}`,
    `Cabin: ${booking.cabin.toUpperCase()}   |   Checked Bag: ${flight.bagKg} kg`,
    `----------------------------------------------------------------`,
    'PASSENGERS & SEATS:',
    ...booking.passengers.map(
      (p, i) =>
        `${i + 1}. ${p.title} ${p.firstName} ${p.lastName} | Doc: ${p.docType.toUpperCase()} ${p.docNumber} | Seat: ${p.seat || 'TBA'}`
    ),
    `----------------------------------------------------------------`,
    `Total Paid: ${formatMoney(booking.total, booking.currency)}`,
    `Contact: ${booking.contactEmail} | ${booking.contactPhone}`,
    `Support (Meru, Kenya): +254 781 037 456 | mzeeraiji@gmail.com`,
  ];

  const streamOps = [
    'BT',
    '/F1 14 Tf',
    '48 760 Td',
    `(${escapePdfText(lines[0])}) Tj`,
    '/F1 10 Tf',
    ...lines.slice(1).map((line) => `0 -20 Td (${escapePdfText(line)}) Tj`),
    'ET',
  ].join('\n');

  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objects.push(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n'
  );
  objects.push(
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamOps, 'utf8')} >>\nstream\n${streamOps}\nendstream\nendobj\n`
  );
  objects.push(
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
  );

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${offsets[i].toString().padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}
