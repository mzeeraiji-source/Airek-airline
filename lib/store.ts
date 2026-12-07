/**
 * Server-side persistent store and FlightProvider abstraction for AERIQ Kenya.
 * Uses local JSON persistence in .data/aeriq-db.json so all bookings, seat holds,
 * payments, flights, and admin edits survive reloads without requiring external DB keys.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  SEED_ADDONS,
  SEED_AIRCRAFT,
  SEED_AIRLINES,
  SEED_AIRPORTS,
  SEED_DESTINATIONS,
  SEED_PROFILES,
  SEED_TEMPLATES,
} from './seed';
import {
  buildFareIncludes,
  calculateCancellationRefund,
  calculateDynamicFare,
  calculateTaxes,
} from './pricing';
import { DEFAULT_USD_KES_RATE } from './money';
import { generatePnr } from './pnr';
import { buildSeatMap, type SeatRow } from './seatmap';
import type {
  Addon,
  AircraftType,
  Airline,
  Airport,
  AuditEvent,
  Booking,
  BookingPassenger,
  CabinClass,
  Destination,
  EmailLog,
  Fare,
  FeedbackLog,
  Flight,
  FlightSearchResult,
  FlightTemplate,
  Payment,
  PayMethod,
  Profile,
  SavedPassenger,
  SearchLog,
  SeatHold,
  TripScope,
} from './types';

export interface AeriqDatabase {
  profiles: Profile[];
  passwordHashes: Record<string, string>; // email -> scrypt salt:hash
  airports: Airport[];
  airlines: Airline[];
  aircraftTypes: AircraftType[];
  templates: FlightTemplate[];
  flights: Flight[];
  fares: Fare[];
  addons: Addon[];
  destinations: Destination[];
  bookings: Booking[];
  seatHolds: SeatHold[];
  payments: Payment[];
  savedPassengers: SavedPassenger[];
  emailLogs: EmailLog[];
  searchLogs: SearchLog[];
  auditEvents: AuditEvent[];
  feedbackLogs: FeedbackLog[];
  fxRate: { base: 'USD'; quote: 'KES'; rate: number; fetchedAt: string };
  lastGeneratedAt: string;
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'aeriq-ke-data')
  : path.join(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'aeriq-db.json');

declare global {
  var __AERIQ_DB__: AeriqDatabase | undefined;
}

function nairobiDateStr(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function nairobiTimeStr(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function nairobiIsoWeekday(date: Date): number {
  const str = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Nairobi',
    weekday: 'short',
  }).format(date);
  const map: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return map[str] ?? 1;
}

function buildEatUtcIso(dateYmd: string, depTimeHm: string): string {
  // Africa/Nairobi is UTC+03:00 year-round (no DST)
  return new Date(`${dateYmd}T${depTimeHm}:00+03:00`).toISOString();
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
}

export function expandTemplatesToFlights(
  templates: FlightTemplate[],
  existingFlights: Flight[],
  existingFares: Fare[],
  horizonDays: number = 90
): { flights: Flight[]; fares: Fare[] } {
  const now = new Date();
  const flightsByKey = new Map<string, Flight>();
  for (const f of existingFlights) {
    flightsByKey.set(`${f.flightNo}::${f.depAt}`, f);
  }
  const fareByKey = new Map<string, Fare>();
  for (const fa of existingFares) {
    fareByKey.set(`${fa.flightId}::${fa.cabin}`, fa);
  }

  const gatesDomestic = ['B2', 'B4', 'B7', 'C1', 'C3'];
  const gatesIntl = ['A4', 'A8', 'A11', 'A14', 'A16'];

  for (let offset = 0; offset < horizonDays; offset++) {
    const dayDate = new Date(now.getTime() + offset * 86_400_000);
    const ymd = nairobiDateStr(dayDate);
    const weekday = nairobiIsoWeekday(dayDate);

    for (const tpl of templates) {
      if (!tpl.active || !tpl.days.includes(weekday)) continue;
      const depAt = buildEatUtcIso(ymd, tpl.depTime);
      const key = `${tpl.flightNo}::${depAt}`;
      let flight = flightsByKey.get(key);

      if (!flight) {
        const depMs = new Date(depAt).getTime();
        const arrAt = new Date(depMs + tpl.durationMin * 60_000).toISOString();
        const gatePool = tpl.scope === 'domestic' ? gatesDomestic : gatesIntl;
        const gate = gatePool[(offset + tpl.flightNo.length) % gatePool.length];
        flight = {
          id: `fl-${tpl.id}-${ymd}`,
          templateId: tpl.id,
          airline: tpl.airline,
          flightNo: tpl.flightNo,
          origin: tpl.origin,
          dest: tpl.dest,
          depAt,
          arrAt,
          durationMin: tpl.durationMin,
          stops: tpl.stops,
          via: tpl.via,
          aircraft: tpl.aircraft,
          scope: tpl.scope,
          bagKg: tpl.bagKg,
          gate,
          terminalDep: tpl.terminalDep,
          terminalArr: tpl.terminalArr,
          status: 'scheduled',
        };
        flightsByKey.set(key, flight);
      }

      const cabins: CabinClass[] = ['economy', 'premium', 'business'];
      for (const cabin of cabins) {
        const fKey = `${flight.id}::${cabin}`;
        if (!fareByKey.has(fKey)) {
          const price = calculateDynamicFare({
            basePrice: tpl.basePrice,
            currency: tpl.currency,
            depAt: new Date(flight.depAt),
            now,
            cabin,
            flightSeed: `${tpl.flightNo}-${ymd}`,
          });
          fareByKey.set(fKey, {
            id: `fare-${flight.id}-${cabin}`,
            flightId: flight.id,
            cabin,
            price,
            currency: tpl.currency,
            seatsLeft: cabin === 'economy' ? 18 : cabin === 'premium' ? 8 : 4,
            includes: buildFareIncludes(cabin, tpl.bagKg, tpl.scope),
          });
        }
      }
    }
  }

  return {
    flights: Array.from(flightsByKey.values()),
    fares: Array.from(fareByKey.values()),
  };
}

function createInitialDb(): AeriqDatabase {
  const expanded = expandTemplatesToFlights(SEED_TEMPLATES, [], [], 90);
  const now = new Date();
  const futureDate = nairobiDateStr(new Date(now.getTime() + 4 * 86_400_000));
  const upcomingFlight =
    expanded.flights.find(
      (f) => f.origin === 'NBO' && f.dest === 'MBA' && nairobiDateStr(new Date(f.depAt)) === futureDate
    ) ?? expanded.flights[0];

  const intlDate = nairobiDateStr(new Date(now.getTime() + 11 * 86_400_000));
  const intlFlight =
    expanded.flights.find(
      (f) => f.origin === 'NBO' && f.dest === 'DXB' && nairobiDateStr(new Date(f.depAt)) === intlDate
    ) ?? expanded.flights.find((f) => f.scope === 'international') ?? expanded.flights[1];

  const upcomingFare = expanded.fares.find(
    (fa) => fa.flightId === upcomingFlight.id && fa.cabin === 'economy'
  )!;
  const intlFare = expanded.fares.find(
    (fa) => fa.flightId === intlFlight.id && fa.cabin === 'economy'
  )!;

  const upcomingTaxes = calculateTaxes(upcomingFare.price, upcomingFlight.scope);
  const intlTaxes = calculateTaxes(intlFare.price, intlFlight.scope);

  const sampleBookings: Booking[] = [
    {
      id: 'bk-sample-1',
      pnr: 'KQ842M',
      userId: 'user-traveler-ke',
      flightId: upcomingFlight.id,
      cabin: 'economy',
      status: 'ticketed',
      adults: 1,
      children: 0,
      infants: 0,
      currency: upcomingFare.currency,
      subtotal: upcomingFare.price,
      taxes: upcomingTaxes,
      addonsTotal: 0,
      seatsTotal: 0,
      total: upcomingFare.price + upcomingTaxes,
      fxRate: DEFAULT_USD_KES_RATE,
      contactEmail: 'amina@aeriq.ke',
      contactPhone: '254712345678',
      createdAt: new Date(now.getTime() - 2 * 86_400_000).toISOString(),
      passengers: [
        {
          id: 'pax-sample-1',
          bookingId: 'bk-sample-1',
          flightId: upcomingFlight.id,
          title: 'Ms',
          firstName: 'Amina',
          lastName: 'Wanjiku',
          dob: '1995-04-12',
          nationality: 'KE',
          docType: 'id',
          docNumber: '32456789',
          seat: '6A',
          seatPrice: 0,
          active: true,
        },
      ],
      addons: [],
      payment: {
        id: 'pay-sample-1',
        bookingId: 'bk-sample-1',
        method: 'mpesa',
        status: 'success',
        amount: upcomingFare.price + upcomingTaxes,
        currency: upcomingFare.currency,
        phone: '254712345678',
        mpesaReceipt: 'UAK49M28PL',
        createdAt: new Date(now.getTime() - 2 * 86_400_000).toISOString(),
      },
    },
    {
      id: 'bk-sample-2',
      pnr: 'AQ519D',
      userId: 'user-admin-meru',
      flightId: intlFlight.id,
      cabin: 'economy',
      status: 'ticketed',
      adults: 1,
      children: 0,
      infants: 0,
      currency: intlFare.currency,
      subtotal: intlFare.price,
      taxes: intlTaxes,
      addonsTotal: 0,
      seatsTotal: 0,
      total: intlFare.price + intlTaxes,
      fxRate: DEFAULT_USD_KES_RATE,
      contactEmail: 'mzeeraiji@gmail.com',
      contactPhone: '254781037456',
      createdAt: new Date(now.getTime() - 86_400_000).toISOString(),
      passengers: [
        {
          id: 'pax-sample-2',
          bookingId: 'bk-sample-2',
          flightId: intlFlight.id,
          title: 'Mr',
          firstName: 'Brian',
          lastName: 'Mwenda',
          dob: '1992-08-21',
          nationality: 'KE',
          docType: 'passport',
          docNumber: 'AK0948212',
          seat: '14A',
          seatPrice: 0,
          active: true,
        },
      ],
      addons: [],
      payment: {
        id: 'pay-sample-2',
        bookingId: 'bk-sample-2',
        method: 'mpesa',
        status: 'success',
        amount: intlFare.price + intlTaxes,
        currency: intlFare.currency,
        phone: '254781037456',
        mpesaReceipt: 'UBJ71Q92TR',
        createdAt: new Date(now.getTime() - 86_400_000).toISOString(),
      },
    },
  ];

  const sampleSearchLogs: SearchLog[] = [
    {
      id: 'sl-seed-1',
      origin: 'NBO',
      dest: 'MBA',
      travelDate: futureDate,
      cabin: 'economy',
      scope: 'domestic',
      passengersCount: 1,
      source: 'manual',
      resultsCount: 4,
      createdAt: new Date(now.getTime() - 5 * 86_400_000).toISOString(),
    },
    {
      id: 'sl-seed-2',
      origin: 'NBO',
      dest: 'DXB',
      travelDate: intlDate,
      cabin: 'business',
      scope: 'international',
      passengersCount: 1,
      source: 'ai',
      resultsCount: 2,
      queryText: 'Nairobi to Dubai business class next week',
      createdAt: new Date(now.getTime() - 4 * 86_400_000).toISOString(),
    },
    {
      id: 'sl-seed-3',
      origin: 'WIL',
      dest: 'NYK',
      travelDate: futureDate,
      cabin: 'economy',
      scope: 'domestic',
      passengersCount: 2,
      source: 'manual',
      resultsCount: 2,
      createdAt: new Date(now.getTime() - 3 * 86_400_000).toISOString(),
    },
    {
      id: 'sl-seed-4',
      origin: 'NBO',
      dest: 'KIS',
      travelDate: futureDate,
      cabin: 'economy',
      scope: 'domestic',
      passengersCount: 1,
      source: 'ai',
      resultsCount: 2,
      queryText: 'cheapest flight to Kisumu this week',
      createdAt: new Date(now.getTime() - 2 * 86_400_000).toISOString(),
    },
    {
      id: 'sl-seed-5',
      origin: 'NBO',
      dest: 'LHR',
      travelDate: intlDate,
      cabin: 'premium',
      scope: 'international',
      passengersCount: 1,
      source: 'explore_3d',
      resultsCount: 3,
      createdAt: new Date(now.getTime() - 86_400_000).toISOString(),
    },
    {
      id: 'sl-seed-6',
      origin: 'NBO',
      dest: 'MBA',
      travelDate: futureDate,
      cabin: 'economy',
      scope: 'domestic',
      passengersCount: 2,
      source: 'manual',
      resultsCount: 4,
      createdAt: new Date(now.getTime() - 12 * 3_600_000).toISOString(),
    },
  ];

  const sampleAuditEvents: AuditEvent[] = [
    {
      id: 'ae-seed-1',
      category: 'payment',
      action: 'MPESA_STK_CONFIRMED',
      actorEmail: 'amina@aeriq.ke',
      bookingId: 'bk-sample-1',
      pnr: 'KQ842M',
      metadata: { receipt: 'UAK49M28PL', amountKes: upcomingFare.price + upcomingTaxes },
      createdAt: new Date(now.getTime() - 2 * 86_400_000).toISOString(),
    },
    {
      id: 'ae-seed-2',
      category: 'seat',
      action: 'SEAT_ASSIGNED',
      actorEmail: 'mzeeraiji@gmail.com',
      bookingId: 'bk-sample-2',
      pnr: 'AQ519D',
      metadata: { seat: '14A', route: 'NBO-DXB' },
      createdAt: new Date(now.getTime() - 86_400_000).toISOString(),
    },
  ];

  const sampleFeedbackLogs: FeedbackLog[] = [
    {
      id: 'fb-seed-1',
      userEmail: 'amina@aeriq.ke',
      phone: '254712345678',
      topic: 'mpesa',
      rating: 5,
      message: 'M-Pesa STK prompt arrived in 3 seconds and QR boarding pass loaded offline at JKIA.',
      platform: 'android_twa',
      createdAt: new Date(now.getTime() - 36 * 3_600_000).toISOString(),
    },
    {
      id: 'fb-seed-2',
      userEmail: 'mzeeraiji@gmail.com',
      phone: '254781037456',
      topic: 'route_request',
      rating: 5,
      message: 'Nanyuki (NYK) quick jump from Meru works great. Would love seasonal Mara charters too.',
      platform: 'web',
      createdAt: new Date(now.getTime() - 14 * 3_600_000).toISOString(),
    },
  ];

  return {
    profiles: [...SEED_PROFILES],
    passwordHashes: {
      'mzeeraiji@gmail.com': hashPassword('AeriqAdmin2026!'),
      'amina@aeriq.ke': hashPassword('KenyaFly2026!'),
    },
    airports: [...SEED_AIRPORTS],
    airlines: [...SEED_AIRLINES],
    aircraftTypes: [...SEED_AIRCRAFT],
    templates: [...SEED_TEMPLATES],
    flights: expanded.flights,
    fares: expanded.fares,
    addons: [...SEED_ADDONS],
    destinations: [...SEED_DESTINATIONS],
    bookings: sampleBookings,
    seatHolds: [],
    payments: sampleBookings.map((b) => b.payment!).filter(Boolean),
    savedPassengers: [
      {
        id: 'sp-1',
        userId: 'user-traveler-ke',
        title: 'Ms',
        firstName: 'Amina',
        lastName: 'Wanjiku',
        dob: '1995-04-12',
        nationality: 'KE',
        docType: 'id',
        docNumber: '32456789',
      },
      {
        id: 'sp-2',
        userId: 'user-admin-meru',
        title: 'Mr',
        firstName: 'Brian',
        lastName: 'Mwenda',
        dob: '1992-08-21',
        nationality: 'KE',
        docType: 'passport',
        docNumber: 'AK0948212',
      },
    ],
    emailLogs: [
      {
        id: 'em-1',
        bookingId: 'bk-sample-1',
        toEmail: 'amina@aeriq.ke',
        subject: 'AERIQ E-Ticket KQ842M · NBO -> MBA',
        status: 'sent',
        sentAt: new Date(now.getTime() - 2 * 86_400_000).toISOString(),
      },
      {
        id: 'em-2',
        bookingId: 'bk-sample-2',
        toEmail: 'mzeeraiji@gmail.com',
        subject: 'AERIQ E-Ticket AQ519D · NBO -> DXB',
        status: 'sent',
        sentAt: new Date(now.getTime() - 86_400_000).toISOString(),
      },
    ],
    searchLogs: sampleSearchLogs,
    auditEvents: sampleAuditEvents,
    feedbackLogs: sampleFeedbackLogs,
    fxRate: {
      base: 'USD',
      quote: 'KES',
      rate: DEFAULT_USD_KES_RATE,
      fetchedAt: now.toISOString(),
    },
    lastGeneratedAt: now.toISOString(),
  };
}

export function getDb(): AeriqDatabase {
  if (globalThis.__AERIQ_DB__) {
    return globalThis.__AERIQ_DB__;
  }
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as AeriqDatabase;
      parsed.searchLogs ??= [];
      parsed.auditEvents ??= [];
      parsed.feedbackLogs ??= [];
      globalThis.__AERIQ_DB__ = parsed;
      return parsed;
    }
  } catch {
    // Fall back to fresh seed
  }
  const fresh = createInitialDb();
  globalThis.__AERIQ_DB__ = fresh;
  persistDb(fresh);
  return fresh;
}

export function persistDb(db: AeriqDatabase = getDb()): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db), 'utf8');
  } catch {
    // Non-fatal in read-only environments
  }
}

export function expireHoldsInStore(): number {
  const db = getDb();
  const nowMs = Date.now();
  const expiredBookingIds = new Set<string>();
  db.seatHolds = db.seatHolds.filter((h) => {
    const expired = new Date(h.expiresAt).getTime() <= nowMs;
    if (expired) expiredBookingIds.add(h.bookingId);
    return !expired;
  });

  let count = 0;
  for (const b of db.bookings) {
    if (
      expiredBookingIds.has(b.id) &&
      (b.status === 'held' || b.status === 'draft' || b.status === 'pending_payment')
    ) {
      b.status = 'expired';
      b.holdExpiresAt = undefined;
      count++;
    }
  }
  if (count > 0 || expiredBookingIds.size > 0) {
    persistDb(db);
  }
  return count;
}

export interface FlightSearchParams {
  origin: string;
  dest: string;
  date: string; // YYYY-MM-DD in Africa/Nairobi
  cabin?: CabinClass;
  scope?: TripScope;
  filter?: 'all' | 'cheapest' | 'fastest' | 'nonstop' | 'morning';
}

export function searchFlightsInStore(params: FlightSearchParams): FlightSearchResult[] {
  const db = getDb();
  const cabin: CabinClass = params.cabin ?? 'economy';
  const origin = params.origin.toUpperCase();
  const dest = params.dest.toUpperCase();

  const matchingFlights = db.flights.filter((f) => {
    if (f.origin !== origin || f.dest !== dest) return false;
    if (f.status === 'cancelled') return false;
    return nairobiDateStr(new Date(f.depAt)) === params.date;
  });

  const airportMap = new Map(db.airports.map((a) => [a.iata, a]));
  const airlineMap = new Map(db.airlines.map((a) => [a.code, a]));
  const aircraftMap = new Map(db.aircraftTypes.map((a) => [a.code, a]));

  let results: FlightSearchResult[] = matchingFlights
    .map((flight): FlightSearchResult | null => {
      const flightFares = db.fares.filter((fa) => fa.flightId === flight.id);
      const selectedFare = flightFares.find((fa) => fa.cabin === cabin) ?? flightFares[0];
      const airlineInfo = airlineMap.get(flight.airline)!;
      const originAirport = airportMap.get(flight.origin)!;
      const destAirport = airportMap.get(flight.dest)!;
      const aircraftInfo = aircraftMap.get(flight.aircraft)!;
      if (!selectedFare || !airlineInfo || !originAirport || !destAirport || !aircraftInfo) {
        return null;
      }

      const depDay = nairobiDateStr(new Date(flight.depAt));
      const arrDay = new Intl.DateTimeFormat('en-CA', {
        timeZone: destAirport.tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(flight.arrAt));

      return {
        flight,
        airlineInfo,
        originAirport,
        destAirport,
        aircraftInfo,
        selectedFare,
        fares: flightFares,
        badges: [],
        arrivesNextDay: arrDay > depDay,
      };
    })
    .filter((x): x is FlightSearchResult => x !== null);

  if (results.length === 0) return [];

  const minPrice = Math.min(...results.map((r) => r.selectedFare.price));
  const minDur = Math.min(...results.map((r) => r.flight.durationMin));

  results = results.map((r) => {
    const badges: ('Cheapest' | 'Fastest' | 'Best value')[] = [];
    if (r.selectedFare.price === minPrice) badges.push('Cheapest');
    if (r.flight.durationMin === minDur) badges.push('Fastest');
    if (r.flight.stops === 0 && r.selectedFare.price <= minPrice * 1.15 && badges.length === 0) {
      badges.push('Best value');
    }
    return { ...r, badges };
  });

  if (params.filter === 'nonstop') {
    results = results.filter((r) => r.flight.stops === 0);
  } else if (params.filter === 'morning') {
    results = results.filter((r) => parseInt(nairobiTimeStr(new Date(r.flight.depAt)).slice(0, 2), 10) < 12);
  }

  if (params.filter === 'fastest') {
    results.sort((a, b) => a.flight.durationMin - b.flight.durationMin);
  } else {
    results.sort((a, b) => a.selectedFare.price - b.selectedFare.price);
  }

  return results;
}

export function getMinFareByDay(params: {
  origin: string;
  dest: string;
  centerDate: string;
  cabin?: CabinClass;
}): Array<{ day: string; minPrice: number | null; currency: 'KES' | 'USD'; count: number }> {
  const db = getDb();
  const cabin = params.cabin ?? 'economy';
  const origin = params.origin.toUpperCase();
  const dest = params.dest.toUpperCase();
  const center = new Date(`${params.centerDate}T12:00:00+03:00`);
  const days: Array<{ day: string; minPrice: number | null; currency: 'KES' | 'USD'; count: number }> = [];

  for (let offset = -2; offset <= 2; offset++) {
    const d = new Date(center.getTime() + offset * 86_400_000);
    const ymd = nairobiDateStr(d);
    const matching = db.flights.filter(
      (f) => f.origin === origin && f.dest === dest && f.status !== 'cancelled' && nairobiDateStr(new Date(f.depAt)) === ymd
    );
    const prices = matching
      .map((f) => db.fares.find((fa) => fa.flightId === f.id && fa.cabin === cabin))
      .filter((fa): fa is Fare => Boolean(fa));

    const scopeCurrency =
      db.airports.find((a) => a.iata === dest)?.scope === 'international' ? 'USD' : 'KES';

    days.push({
      day: ymd,
      minPrice: prices.length ? Math.min(...prices.map((p) => p.price)) : null,
      currency: prices[0]?.currency ?? scopeCurrency,
      count: matching.length,
    });
  }
  return days;
}

export function getFlightWithDetails(flightId: string) {
  const db = getDb();
  const flight = db.flights.find((f) => f.id === flightId);
  if (!flight) return null;
  const fares = db.fares.filter((fa) => fa.flightId === flight.id);
  const airline = db.airlines.find((a) => a.code === flight.airline)!;
  const origin = db.airports.find((a) => a.iata === flight.origin)!;
  const dest = db.airports.find((a) => a.iata === flight.dest)!;
  const aircraft = db.aircraftTypes.find((a) => a.code === flight.aircraft)!;
  return { flight, fares, airline, origin, dest, aircraft };
}

export function getSeatMapForFlight(flightId: string, currentBookingId?: string): SeatRow[] | null {
  expireHoldsInStore();
  const db = getDb();
  const details = getFlightWithDetails(flightId);
  if (!details) return null;

  const bookedSeats: string[] = [];
  for (const b of db.bookings) {
    if (b.flightId === flightId && (b.status === 'ticketed' || b.status === 'paid')) {
      for (const p of b.passengers) {
        if (p.active && p.seat) bookedSeats.push(p.seat);
      }
    }
  }

  return buildSeatMap({
    flightId,
    aircraft: details.aircraft,
    scope: details.flight.scope,
    currency: details.fares[0]?.currency ?? 'KES',
    bookedSeats,
    holds: db.seatHolds,
    currentBookingId,
  });
}

export function createDraftBooking(params: {
  userId: string;
  flightId: string;
  cabin: CabinClass;
  adults: number;
  children: number;
  infants: number;
  addonCodes: string[];
  contactEmail: string;
  contactPhone: string;
}): Booking {
  const db = getDb();
  const details = getFlightWithDetails(params.flightId);
  if (!details) {
    throw new Error('Flight not found');
  }
  const fare = details.fares.find((f) => f.cabin === params.cabin);
  if (!fare) {
    throw new Error('Selected cabin fare not found');
  }

  const paxMultiplier = params.adults + params.children * 0.75 + params.infants * 0.15;
  const subtotal = Math.round(fare.price * paxMultiplier);
  const taxes = calculateTaxes(subtotal, details.flight.scope);

  const selectedAddons = db.addons
    .filter((a) => params.addonCodes.includes(a.code) && a.active)
    .map((a) => ({
      addonId: a.id,
      code: a.code,
      name: a.name,
      qty: 1,
      price: fare.currency === 'KES' ? a.priceKes : a.priceUsd,
    }));

  const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.price * a.qty, 0);
  const existingPnrs = new Set(db.bookings.map((b) => b.pnr));
  const pnr = generatePnr(existingPnrs);

  const booking: Booking = {
    id: `bk-${crypto.randomUUID().slice(0, 8)}`,
    pnr,
    userId: params.userId,
    flightId: params.flightId,
    cabin: params.cabin,
    status: 'draft',
    adults: params.adults,
    children: params.children,
    infants: params.infants,
    currency: fare.currency,
    subtotal,
    taxes,
    addonsTotal,
    seatsTotal: 0,
    total: subtotal + taxes + addonsTotal,
    fxRate: db.fxRate.rate,
    contactEmail: params.contactEmail,
    contactPhone: params.contactPhone,
    createdAt: new Date().toISOString(),
    passengers: [],
    addons: selectedAddons,
  };

  db.bookings.unshift(booking);
  db.auditEvents.unshift({
    id: `ae-${crypto.randomUUID().slice(0, 8)}`,
    category: 'booking',
    action: 'DRAFT_CREATED',
    actorEmail: params.contactEmail,
    bookingId: booking.id,
    pnr: booking.pnr,
    metadata: { route: `${details.flight.origin}-${details.flight.dest}`, cabin: params.cabin },
    createdAt: new Date().toISOString(),
  });
  persistDb(db);
  return booking;
}

export function updateBookingPassengers(params: {
  bookingId: string;
  userId: string;
  isAdmin: boolean;
  contactEmail: string;
  contactPhone: string;
  passengers: Array<{
    title: 'Mr' | 'Ms' | 'Mrs' | 'Dr';
    firstName: string;
    lastName: string;
    dob: string;
    nationality: string;
    docType: 'id' | 'passport';
    docNumber: string;
    savePassenger?: boolean;
  }>;
}): Booking {
  const db = getDb();
  const booking = db.bookings.find((b) => b.id === params.bookingId);
  if (!booking) throw new Error('Booking not found');
  if (!params.isAdmin && booking.userId !== params.userId) {
    throw new Error('Forbidden');
  }
  const details = getFlightWithDetails(booking.flightId);
  if (!details) throw new Error('Flight not found');

  if (details.flight.scope === 'international') {
    const nonPassport = params.passengers.find((p) => p.docType !== 'passport');
    if (nonPassport) {
      throw new Error('International flights require a valid Passport');
    }
  }

  booking.contactEmail = params.contactEmail;
  booking.contactPhone = params.contactPhone;

  const existingByIndex = booking.passengers;
  booking.passengers = params.passengers.map((p, idx) => ({
    id: existingByIndex[idx]?.id ?? `pax-${crypto.randomUUID().slice(0, 8)}`,
    bookingId: booking.id,
    flightId: booking.flightId,
    title: p.title,
    firstName: p.firstName,
    lastName: p.lastName,
    dob: p.dob,
    nationality: p.nationality.toUpperCase(),
    docType: p.docType,
    docNumber: p.docNumber.toUpperCase(),
    seat: existingByIndex[idx]?.seat,
    seatPrice: existingByIndex[idx]?.seatPrice ?? 0,
    active: true,
  }));

  // Save passenger profiles if requested
  for (const p of params.passengers) {
    if (p.savePassenger) {
      const exists = db.savedPassengers.some(
        (sp) => sp.userId === booking.userId && sp.docNumber === p.docNumber.toUpperCase()
      );
      if (!exists) {
        db.savedPassengers.push({
          id: `sp-${crypto.randomUUID().slice(0, 8)}`,
          userId: booking.userId,
          title: p.title,
          firstName: p.firstName,
          lastName: p.lastName,
          dob: p.dob,
          nationality: p.nationality.toUpperCase(),
          docType: p.docType,
          docNumber: p.docNumber.toUpperCase(),
        });
      }
    }
  }

  persistDb(db);
  return booking;
}

export function holdSeatInStore(params: {
  bookingId: string;
  flightId: string;
  seat: string;
  userId: string;
  isAdmin: boolean;
  minutes?: number;
}): { expiresAt: string; booking: Booking } {
  expireHoldsInStore();
  const db = getDb();
  const booking = db.bookings.find((b) => b.id === params.bookingId);
  if (!booking) throw new Error('Booking not found');
  if (!params.isAdmin && booking.userId !== params.userId) {
    throw new Error('Not your booking');
  }

  const map = getSeatMapForFlight(params.flightId, booking.id);
  if (!map) throw new Error('Flight not found');

  const cell = map.flatMap((r) => r.groups.flat()).find((c) => c.code === params.seat);
  if (!cell) throw new Error('Invalid seat code');
  if (cell.status === 'taken') throw new Error('SEAT_TAKEN');
  if (cell.status === 'held_other') throw new Error('SEAT_HELD');

  // Remove any previous hold for this booking on this flight
  db.seatHolds = db.seatHolds.filter(
    (h) => !(h.bookingId === booking.id && h.flightId === params.flightId)
  );

  const mins = params.minutes ?? 10;
  const expiresAt = new Date(Date.now() + mins * 60_000).toISOString();
  db.seatHolds.push({
    flightId: params.flightId,
    seat: params.seat,
    bookingId: booking.id,
    expiresAt,
  });

  // Business class gets extra-legroom seats included free
  const seatCost = booking.cabin === 'business' ? 0 : cell.price;

  if (booking.passengers.length > 0) {
    booking.passengers[0].seat = params.seat;
    booking.passengers[0].seatPrice = seatCost;
  }
  booking.seatsTotal = seatCost;
  booking.total = booking.subtotal + booking.taxes + booking.addonsTotal + booking.seatsTotal;
  booking.holdExpiresAt = expiresAt;
  booking.status = 'held';
  db.auditEvents.unshift({
    id: `ae-${crypto.randomUUID().slice(0, 8)}`,
    category: 'seat',
    action: 'SEAT_HELD',
    actorEmail: booking.contactEmail,
    bookingId: booking.id,
    pnr: booking.pnr,
    metadata: { seat: params.seat },
    createdAt: new Date().toISOString(),
  });

  persistDb(db);
  return { expiresAt, booking };
}

export function confirmBookingPayment(params: {
  bookingId: string;
  method: PayMethod;
  amount: number;
  currency: 'KES' | 'USD';
  phone?: string;
  providerRef?: string;
  mpesaCheckoutId?: string;
  mpesaReceipt?: string;
}): Booking {
  const db = getDb();
  const booking = db.bookings.find((b) => b.id === params.bookingId);
  if (!booking) throw new Error('Booking not found');

  // Idempotent if already ticketed
  if (booking.status === 'ticketed') return booking;

  const held = db.seatHolds.find((h) => h.bookingId === booking.id);
  if (held && booking.passengers.length > 0 && !booking.passengers[0].seat) {
    booking.passengers[0].seat = held.seat;
  }
  if (booking.passengers.length > 0 && !booking.passengers[0].seat) {
    // Assign next available seat automatically if traveler skipped seat map
    const map = getSeatMapForFlight(booking.flightId, booking.id);
    const firstOpen = map?.flatMap((r) => r.groups.flat()).find((c) => c.status === 'available');
    if (firstOpen) {
      booking.passengers[0].seat = firstOpen.code;
    }
  }
  db.seatHolds = db.seatHolds.filter((h) => h.bookingId !== booking.id);

  booking.status = 'ticketed';
  booking.holdExpiresAt = undefined;

  const fare = db.fares.find((f) => f.flightId === booking.flightId && f.cabin === booking.cabin);
  if (fare) {
    fare.seatsLeft = Math.max(0, fare.seatsLeft - (booking.adults + booking.children));
  }

  const payment: Payment = {
    id: `pay-${crypto.randomUUID().slice(0, 8)}`,
    bookingId: booking.id,
    method: params.method,
    status: 'success',
    amount: params.amount,
    currency: params.currency,
    phone: params.phone,
    providerRef: params.providerRef,
    mpesaCheckoutId: params.mpesaCheckoutId,
    mpesaReceipt: params.mpesaReceipt,
    createdAt: new Date().toISOString(),
  };

  booking.payment = payment;
  const existingPayIdx = db.payments.findIndex((p) => p.bookingId === booking.id && p.mpesaCheckoutId === params.mpesaCheckoutId);
  if (existingPayIdx >= 0) {
    db.payments[existingPayIdx] = payment;
  } else {
    db.payments.unshift(payment);
  }

  const flight = db.flights.find((f) => f.id === booking.flightId);
  db.emailLogs.unshift({
    id: `em-${crypto.randomUUID().slice(0, 8)}`,
    bookingId: booking.id,
    toEmail: booking.contactEmail,
    subject: `AERIQ E-Ticket ${booking.pnr} · ${flight?.origin ?? ''} -> ${flight?.dest ?? ''}`,
    status: 'sent',
    sentAt: new Date().toISOString(),
  });

  // Also log owner notification email
  db.emailLogs.unshift({
    id: `em-${crypto.randomUUID().slice(0, 8)}`,
    bookingId: booking.id,
    toEmail: process.env.ADMIN_EMAIL || 'mzeeraiji@gmail.com',
    subject: `[Admin Alert] New Ticket ${booking.pnr} (${params.method.toUpperCase()})`,
    status: 'sent',
    sentAt: new Date().toISOString(),
  });

  db.auditEvents.unshift({
    id: `ae-${crypto.randomUUID().slice(0, 8)}`,
    category: 'payment',
    action: 'TICKET_CONFIRMED',
    actorEmail: booking.contactEmail,
    bookingId: booking.id,
    pnr: booking.pnr,
    metadata: { method: params.method, amount: params.amount, currency: params.currency },
    createdAt: new Date().toISOString(),
  });

  persistDb(db);
  return booking;
}

export function cancelBookingInStore(params: {
  bookingId: string;
  userId: string;
  isAdmin: boolean;
}): { booking: Booking; refundPercent: number; refundAmount: number; policyLabel: string } {
  const db = getDb();
  const booking = db.bookings.find((b) => b.id === params.bookingId);
  if (!booking) throw new Error('Booking not found');
  if (!params.isAdmin && booking.userId !== params.userId) {
    throw new Error('Forbidden');
  }
  if (booking.status === 'cancelled') {
    throw new Error('Booking is already cancelled');
  }

  const flight = db.flights.find((f) => f.id === booking.flightId);
  const hoursToDeparture = flight
    ? (new Date(flight.depAt).getTime() - Date.now()) / 3_600_000
    : 48;

  const refund = calculateCancellationRefund({
    total: booking.total,
    hoursToDeparture,
  });

  booking.status = 'cancelled';
  booking.refundAmount = refund.refundAmount;
  booking.cancelledAt = new Date().toISOString();
  booking.holdExpiresAt = undefined;
  for (const p of booking.passengers) {
    p.active = false;
  }
  db.seatHolds = db.seatHolds.filter((h) => h.bookingId !== booking.id);
  if (booking.payment && refund.refundAmount > 0) {
    booking.payment.status = 'refunded';
  }

  db.auditEvents.unshift({
    id: `ae-${crypto.randomUUID().slice(0, 8)}`,
    category: 'booking',
    action: 'BOOKING_CANCELLED',
    actorEmail: booking.contactEmail,
    bookingId: booking.id,
    pnr: booking.pnr,
    metadata: { refundAmount: refund.refundAmount, refundPercent: refund.refundPercent },
    createdAt: new Date().toISOString(),
  });

  persistDb(db);
  return { booking, ...refund };
}

export function recordSearchLog(entry: Omit<SearchLog, 'id' | 'createdAt'>): SearchLog {
  const db = getDb();
  const item: SearchLog = {
    ...entry,
    id: `sl-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
  };
  db.searchLogs.unshift(item);
  if (db.searchLogs.length > 500) db.searchLogs.length = 500;
  persistDb(db);
  return item;
}

export function recordAuditEvent(entry: Omit<AuditEvent, 'id' | 'createdAt'>): AuditEvent {
  const db = getDb();
  const item: AuditEvent = {
    ...entry,
    id: `ae-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
  };
  db.auditEvents.unshift(item);
  if (db.auditEvents.length > 500) db.auditEvents.length = 500;
  persistDb(db);
  return item;
}

export function recordFeedbackLog(entry: Omit<FeedbackLog, 'id' | 'createdAt'>): FeedbackLog {
  const db = getDb();
  const item: FeedbackLog = {
    ...entry,
    id: `fb-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
  };
  db.feedbackLogs.unshift(item);
  if (db.feedbackLogs.length > 300) db.feedbackLogs.length = 300;
  persistDb(db);
  return item;
}

export async function refreshFxRateInStore(): Promise<{ rate: number; fetchedAt: string }> {
  const db = getDb();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as { rates?: { KES?: number } };
      const rate = json.rates?.KES;
      if (typeof rate === 'number' && rate > 80 && rate < 250) {
        db.fxRate = {
          base: 'USD',
          quote: 'KES',
          rate: Math.round(rate * 100) / 100,
          fetchedAt: new Date().toISOString(),
        };
        persistDb(db);
      }
    }
  } catch {
    // Keep cached rate on network failure
  }
  return { rate: db.fxRate.rate, fetchedAt: db.fxRate.fetchedAt };
}
