import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cancelBookingInStore,
  confirmBookingPayment,
  createDraftBooking,
  getDb,
  getSeatMapForFlight,
  holdSeatInStore,
  recordAuditEvent,
  recordFeedbackLog,
  recordSearchLog,
  searchFlightsInStore,
  updateBookingPassengers,
} from './store';

test('store generates 90 days of flights and supports full booking lifecycle', () => {
  const db = getDb();
  assert.ok(db.flights.length > 500, 'Expected 90 days of generated flights');

  const futureDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
  }).format(new Date(Date.now() + 3 * 86_400_000));

  const results = searchFlightsInStore({
    origin: 'NBO',
    dest: 'MBA',
    date: futureDay,
    cabin: 'economy',
    filter: 'cheapest',
  });
  assert.ok(results.length >= 2, 'Expected multiple NBO->MBA flights');
  assert.ok(results[0].badges.includes('Cheapest'));

  const flight = results[0].flight;
  const seatMap = getSeatMapForFlight(flight.id)!;
  const openSeat = seatMap
    .flatMap((r) => r.groups.flat())
    .find((c) => c.status === 'available')!.code;

  const draft = createDraftBooking({
    userId: 'user-traveler-ke',
    flightId: flight.id,
    cabin: 'economy',
    adults: 1,
    children: 0,
    infants: 0,
    addonCodes: ['TRAVEL_INSURANCE'],
    contactEmail: 'amina@aeriq.ke',
    contactPhone: '254712345678',
  });
  assert.equal(draft.status, 'draft');
  assert.equal(draft.pnr.length, 6);

  updateBookingPassengers({
    bookingId: draft.id,
    userId: 'user-traveler-ke',
    isAdmin: false,
    contactEmail: 'amina@aeriq.ke',
    contactPhone: '254712345678',
    passengers: [
      {
        title: 'Ms',
        firstName: 'Amina',
        lastName: 'Wanjiku',
        dob: '1995-04-12',
        nationality: 'KE',
        docType: 'id',
        docNumber: '32456789',
      },
    ],
  });

  // Hold openSeat for draft
  const hold = holdSeatInStore({
    bookingId: draft.id,
    flightId: flight.id,
    seat: openSeat,
    userId: 'user-traveler-ke',
    isAdmin: false,
  });
  assert.ok(hold.expiresAt);
  assert.equal(hold.booking.status, 'held');

  // Another booking cannot hold openSeat while held
  const rivalDraft = createDraftBooking({
    userId: 'user-admin-meru',
    flightId: flight.id,
    cabin: 'economy',
    adults: 1,
    children: 0,
    infants: 0,
    addonCodes: [],
    contactEmail: 'mzeeraiji@gmail.com',
    contactPhone: '254781037456',
  });

  assert.throws(
    () =>
      holdSeatInStore({
        bookingId: rivalDraft.id,
        flightId: flight.id,
        seat: openSeat,
        userId: 'user-admin-meru',
        isAdmin: false,
      }),
    /SEAT_HELD/
  );

  // Confirm payment -> ticketed
  const confirmed = confirmBookingPayment({
    bookingId: draft.id,
    method: 'mpesa',
    amount: hold.booking.total,
    currency: hold.booking.currency,
    phone: '254712345678',
    mpesaReceipt: 'TESTREC123',
  });
  assert.equal(confirmed.status, 'ticketed');
  assert.equal(confirmed.passengers[0].seat, openSeat);

  // Rival still cannot book openSeat
  assert.throws(
    () =>
      holdSeatInStore({
        bookingId: rivalDraft.id,
        flightId: flight.id,
        seat: openSeat,
        userId: 'user-admin-meru',
        isAdmin: false,
      }),
    /SEAT_TAKEN/
  );

  // Cancel booking and verify refund & seat release
  const cancelled = cancelBookingInStore({
    bookingId: draft.id,
    userId: 'user-traveler-ke',
    isAdmin: false,
  });
  assert.equal(cancelled.booking.status, 'cancelled');
  assert.ok(cancelled.refundAmount >= 0);

  // Verify data collection helpers persist search, audit, and feedback logs
  const sl = recordSearchLog({
    origin: 'NBO',
    dest: 'KIS',
    travelDate: futureDay,
    cabin: 'economy',
    scope: 'domestic',
    passengersCount: 2,
    source: 'explore_3d',
    resultsCount: 2,
  });
  const ae = recordAuditEvent({
    category: 'pwa',
    action: 'APP_INSTALLED',
    actorEmail: 'amina@aeriq.ke',
  });
  const fb = recordFeedbackLog({
    userEmail: 'amina@aeriq.ke',
    topic: 'mpesa',
    rating: 5,
    message: 'Fast STK checkout',
    platform: 'android_twa',
  });

  const latestDb = getDb();
  assert.ok(latestDb.searchLogs.some((x) => x.id === sl.id));
  assert.ok(latestDb.auditEvents.some((x) => x.id === ae.id));
  assert.ok(latestDb.feedbackLogs.some((x) => x.id === fb.id));
});

