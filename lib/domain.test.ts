import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney, usdToKes, kesToUsd } from './money';
import {
  calculateDynamicFare,
  calculateCancellationRefund,
  calculateTaxes,
  buildFareIncludes,
} from './pricing';
import { buildSeatMap, getLayoutColumns } from './seatmap';
import { normalizeKenyanPhone } from './validators';
import { generatePnr, buildFlightIcs, buildBoardingPassPdf } from './pnr';
import { lookupVisaRule } from './visa';
import { getNairobiGreeting } from './i18n';

test('money formatting and FX conversion', () => {
  assert.equal(formatMoney(12500, 'KES'), 'KSh 12,500');
  assert.equal(formatMoney(1240, 'USD'), '$1,240');
  assert.equal(usdToKes(100, 129), 12900);
  assert.equal(kesToUsd(12900, 129), 100);
});

test('dynamic fare scales by cabin and rounds cleanly', () => {
  const now = new Date('2026-12-01T08:00:00Z');
  const dep = new Date('2026-12-10T08:00:00Z');
  const econ = calculateDynamicFare({
    basePrice: 7500,
    currency: 'KES',
    depAt: dep,
    now,
    cabin: 'economy',
    flightSeed: 'KQ602-2026-12-10',
  });
  const prem = calculateDynamicFare({
    basePrice: 7500,
    currency: 'KES',
    depAt: dep,
    now,
    cabin: 'premium',
    flightSeed: 'KQ602-2026-12-10',
  });
  const biz = calculateDynamicFare({
    basePrice: 7500,
    currency: 'KES',
    depAt: dep,
    now,
    cabin: 'business',
    flightSeed: 'KQ602-2026-12-10',
  });

  assert.equal(econ % 100, 0);
  assert.ok(prem > econ);
  assert.ok(biz > prem);
  assert.equal(calculateTaxes(10000, 'domestic'), 1600);
  assert.equal(buildFareIncludes('business', 20, 'international').lounge, true);
});

test('cancellation refund policy calculates brackets accurately', () => {
  assert.equal(calculateCancellationRefund({ total: 10000, hoursToDeparture: 80 }).refundPercent, 85);
  assert.equal(calculateCancellationRefund({ total: 10000, hoursToDeparture: 36 }).refundPercent, 50);
  assert.equal(calculateCancellationRefund({ total: 10000, hoursToDeparture: 12 }).refundPercent, 20);
  assert.equal(calculateCancellationRefund({ total: 10000, hoursToDeparture: 2 }).refundPercent, 0);
});

test('seat map builds layout groups and honours holds and taken seats', () => {
  assert.deepEqual(getLayoutColumns('2-2'), [
    ['A', 'B'],
    ['C', 'D'],
  ]);
  assert.deepEqual(getLayoutColumns('3-3-3'), [
    ['A', 'B', 'C'],
    ['D', 'E', 'F'],
    ['G', 'H', 'J'],
  ]);

  const rows = buildSeatMap({
    flightId: 'fl-test-1',
    aircraft: {
      code: 'E190',
      name: 'Embraer E190',
      layout: '2-2',
      rowStart: 1,
      rowEnd: 5,
      extraLegroomRows: [1],
      exitRows: [1],
    },
    scope: 'domestic',
    currency: 'KES',
    bookedSeats: ['2A'],
    holds: [
      {
        flightId: 'fl-test-1',
        seat: '3D',
        bookingId: 'bk-mine',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
      },
    ],
    currentBookingId: 'bk-mine',
  });

  assert.equal(rows.length, 5);
  assert.equal(rows[1].groups[0][0].status, 'taken'); // 2A booked
  assert.equal(rows[2].groups[1][1].status, 'held_mine'); // 3D held by current booking
  assert.equal(rows[0].groups[0][0].extraLegroom, true);
  assert.equal(rows[0].groups[0][0].position, 'Window');
});

test('Kenyan phone normalization validates +254, 07xx, and 01xx', () => {
  assert.equal(normalizeKenyanPhone('0781037456'), '254781037456');
  assert.equal(normalizeKenyanPhone('+254 781 037 456'), '254781037456');
  assert.equal(normalizeKenyanPhone('0112345678'), '254112345678');
  assert.equal(normalizeKenyanPhone('12345'), null);
});

test('PNR, ICS, PDF, visa rules, and greeting helpers', () => {
  const pnr = generatePnr();
  assert.equal(pnr.length, 6);
  assert.equal(lookupVisaRule('KE', 'GB').requirement, 'UK Visitor Visa Required');
  assert.equal(lookupVisaRule('US', 'KE').requirement, 'Kenya eTA Required');
  assert.equal(getNairobiGreeting('en', 8), 'Good morning');
  assert.equal(getNairobiGreeting('sw', 20), 'Habari ya jioni');

  const sampleBooking = {
    id: 'bk1',
    pnr: 'AQ7X2K',
    userId: 'u1',
    flightId: 'f1',
    cabin: 'economy' as const,
    status: 'ticketed' as const,
    adults: 1,
    children: 0,
    infants: 0,
    currency: 'KES' as const,
    subtotal: 8500,
    taxes: 1360,
    addonsTotal: 0,
    seatsTotal: 0,
    total: 9860,
    fxRate: 129,
    contactEmail: 'amina@aeriq.ke',
    contactPhone: '254781037456',
    createdAt: new Date().toISOString(),
    passengers: [
      {
        id: 'p1',
        bookingId: 'bk1',
        flightId: 'f1',
        title: 'Ms' as const,
        firstName: 'Amina',
        lastName: 'Wanjiku',
        dob: '1995-04-12',
        nationality: 'KE',
        docType: 'id' as const,
        docNumber: '32456789',
        seat: '4A',
        seatPrice: 0,
        active: true,
      },
    ],
    addons: [],
  };

  const sampleFlight = {
    id: 'f1',
    templateId: 't1',
    airline: 'KQ',
    flightNo: 'KQ 602',
    origin: 'NBO',
    dest: 'MBA',
    depAt: '2026-12-10T06:30:00Z',
    arrAt: '2026-12-10T07:35:00Z',
    durationMin: 65,
    stops: 0,
    aircraft: 'E190',
    scope: 'domestic' as const,
    bagKg: 23,
    gate: 'B4',
    terminalDep: '1D',
    terminalArr: '1',
    status: 'scheduled' as const,
  };

  const ics = buildFlightIcs({
    booking: sampleBooking,
    flight: sampleFlight,
    airline: { code: 'KQ', name: 'Kenya Airways', accentColor: '#C8102E', isLcc: false },
    origin: {
      iata: 'NBO',
      name: 'Jomo Kenyatta Intl',
      city: 'Nairobi',
      countryCode: 'KE',
      tz: 'Africa/Nairobi',
      lat: -1.3192,
      lng: 36.9278,
      scope: 'domestic',
    },
    dest: {
      iata: 'MBA',
      name: 'Moi Intl',
      city: 'Mombasa',
      countryCode: 'KE',
      tz: 'Africa/Nairobi',
      lat: -4.0348,
      lng: 39.5942,
      scope: 'domestic',
    },
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('AQ7X2K'));

  const pdf = buildBoardingPassPdf({
    booking: sampleBooking,
    flight: sampleFlight,
    airline: { code: 'KQ', name: 'Kenya Airways', accentColor: '#C8102E', isLcc: false },
    origin: {
      iata: 'NBO',
      name: 'Jomo Kenyatta Intl',
      city: 'Nairobi',
      countryCode: 'KE',
      tz: 'Africa/Nairobi',
      lat: -1.3192,
      lng: 36.9278,
      scope: 'domestic',
    },
    dest: {
      iata: 'MBA',
      name: 'Moi Intl',
      city: 'Mombasa',
      countryCode: 'KE',
      tz: 'Africa/Nairobi',
      lat: -4.0348,
      lng: 39.5942,
      scope: 'domestic',
    },
  });
  assert.ok(pdf.toString('utf8').startsWith('%PDF-1.4'));
});
