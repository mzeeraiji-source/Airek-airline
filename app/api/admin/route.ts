import { NextRequest, NextResponse } from 'next/server';
import { getSessionProfile } from '@/lib/auth';
import {
  cancelBookingInStore,
  confirmBookingPayment,
  expandTemplatesToFlights,
  getDb,
  persistDb,
  recordAuditEvent,
} from '@/lib/store';
import { computeAdminAnalytics, type TimeframeOption } from '@/lib/analytics';
import { getDeploymentStatus } from '@/lib/env';
import type { CabinClass } from '@/lib/types';

function csvCell(val: string | number | undefined | null): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  const profile = await getSessionProfile();
  if (!profile || profile.role !== 'admin') {
    return NextResponse.json(
      { success: false, data: null, error: 'Admin access required.', code: 'FORBIDDEN' },
      { status: 403 }
    );
  }

  const db = getDb();
  const { searchParams } = new URL(req.url);
  const exportFormat = searchParams.get('export');
  const rawTf = searchParams.get('timeframe');
  const timeframe: TimeframeOption =
    rawTf === '7d' || rawTf === '30d' || rawTf === '90d' || rawTf === 'all' ? rawTf : '30d';

  if (exportFormat === 'csv' || exportFormat === 'bookings_csv') {
    const header = 'PNR,Status,Route,Cabin,Passengers,Total,Currency,Email,Phone,CreatedAt';
    const rows = db.bookings.map((b) => {
      const fl = db.flights.find((f) => f.id === b.flightId);
      return [
        csvCell(b.pnr),
        csvCell(b.status),
        csvCell(fl ? `${fl.origin}-${fl.dest}` : ''),
        csvCell(b.cabin),
        csvCell(b.adults + b.children + b.infants),
        csvCell(b.total),
        csvCell(b.currency),
        csvCell(b.contactEmail),
        csvCell(b.contactPhone),
        csvCell(b.createdAt),
      ].join(',');
    });
    return new NextResponse([header, ...rows].join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="aeriq-bookings.csv"',
      },
    });
  }

  if (exportFormat === 'passengers_csv') {
    const header = 'PNR,Route,FullName,Nationality,DocType,DocNumber,Seat,ContactEmail,ContactPhone,Status';
    const rows = db.bookings.flatMap((b) => {
      const fl = db.flights.find((f) => f.id === b.flightId);
      const route = fl ? `${fl.origin}-${fl.dest}` : b.flightId;
      return b.passengers.map((p) =>
        [
          csvCell(b.pnr),
          csvCell(route),
          csvCell(`${p.title} ${p.firstName} ${p.lastName}`),
          csvCell(p.nationality),
          csvCell(p.docType.toUpperCase()),
          csvCell(p.docNumber),
          csvCell(p.seat || 'Unassigned'),
          csvCell(b.contactEmail),
          csvCell(b.contactPhone),
          csvCell(b.status),
        ].join(',')
      );
    });
    return new NextResponse([header, ...rows].join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="aeriq-passengers-manifest.csv"',
      },
    });
  }

  if (exportFormat === 'payments_csv') {
    const header = 'PaymentID,BookingID,Method,Status,Amount,Currency,Phone,ReceiptOrRef,CreatedAt';
    const rows = db.payments.map((p) =>
      [
        csvCell(p.id),
        csvCell(p.bookingId),
        csvCell(p.method),
        csvCell(p.status),
        csvCell(p.amount),
        csvCell(p.currency),
        csvCell(p.phone || ''),
        csvCell(p.mpesaReceipt || p.providerRef || p.mpesaCheckoutId || ''),
        csvCell(p.createdAt),
      ].join(',')
    );
    return new NextResponse([header, ...rows].join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="aeriq-payments.csv"',
      },
    });
  }

  if (exportFormat === 'searches_csv') {
    const header = 'ID,Origin,Dest,TravelDate,Cabin,Scope,Pax,Source,Results,QueryText,CreatedAt';
    const rows = db.searchLogs.map((s) =>
      [
        csvCell(s.id),
        csvCell(s.origin),
        csvCell(s.dest),
        csvCell(s.travelDate),
        csvCell(s.cabin),
        csvCell(s.scope),
        csvCell(s.passengersCount),
        csvCell(s.source),
        csvCell(s.resultsCount),
        csvCell(s.queryText || ''),
        csvCell(s.createdAt),
      ].join(',')
    );
    return new NextResponse([header, ...rows].join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="aeriq-search-logs.csv"',
      },
    });
  }

  const analytics = computeAdminAnalytics({
    bookings: db.bookings,
    flights: db.flights,
    payments: db.payments,
    searchLogs: db.searchLogs,
    auditEvents: db.auditEvents,
    feedbackLogs: db.feedbackLogs,
    activeHoldsCount: db.seatHolds.length,
    fxRate: db.fxRate.rate,
    timeframe,
  });

  if (exportFormat === 'analytics_json') {
    return new NextResponse(JSON.stringify(analytics, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="aeriq-analytics-summary.json"',
      },
    });
  }

  const passengersManifest = db.bookings.flatMap((b) => {
    const fl = db.flights.find((f) => f.id === b.flightId);
    return b.passengers.map((p) => ({
      ...p,
      pnr: b.pnr,
      bookingStatus: b.status,
      route: fl ? `${fl.origin} → ${fl.dest}` : b.flightId,
      flightNo: fl?.flightNo ?? '',
      contactEmail: b.contactEmail,
      contactPhone: b.contactPhone,
      createdAt: b.createdAt,
    }));
  });

  return NextResponse.json({
    success: true,
    data: {
      kpis: {
        totalBookings: db.bookings.length,
        ticketedCount: analytics.kpis.ticketedCount,
        revenueKes: analytics.kpis.revenueKes,
        activeFlights: db.flights.length,
        activeHolds: db.seatHolds.length,
        usersCount: db.profiles.length,
      },
      analytics,
      bookings: db.bookings.slice(0, 120).map((b) => ({
        ...b,
        flight: db.flights.find((f) => f.id === b.flightId),
      })),
      passengersManifest: passengersManifest.slice(0, 200),
      templates: db.templates,
      flights: db.flights.slice(0, 80).map((fl) => ({
        ...fl,
        fares: db.fares.filter((fa) => fa.flightId === fl.id),
      })),
      payments: db.payments.slice(0, 100),
      searchLogs: db.searchLogs.slice(0, 120),
      auditEvents: db.auditEvents.slice(0, 120),
      feedbackLogs: db.feedbackLogs.slice(0, 80),
      users: db.profiles,
      destinations: db.destinations,
      emailLogs: db.emailLogs.slice(0, 100),
      fxRate: db.fxRate,
      twaStatus: {
        packageName: 'ke.aeriq.app',
        assetLinksPath: '/.well-known/assetlinks.json',
        manifestPath: '/manifest.webmanifest',
        serviceWorkerPath: '/sw.js',
        offlineFallbackPath: '/offline.html',
      },
      deployment: getDeploymentStatus(req.nextUrl.origin),
    },
    error: null,
    code: 'OK',
  });
}

export async function POST(req: NextRequest) {
  const profile = await getSessionProfile();
  if (!profile || profile.role !== 'admin') {
    return NextResponse.json(
      { success: false, data: null, error: 'Admin access required.', code: 'FORBIDDEN' },
      { status: 403 }
    );
  }

  const db = getDb();
  const body = (await req.json()) as {
    action:
      | 'update_fare'
      | 'update_flight_status'
      | 'create_template'
      | 'update_destination'
      | 'confirm_ticket'
      | 'cancel_refund'
      | 'reassign_seat'
      | 'resend_ticket_log';
    flightId?: string;
    bookingId?: string;
    seat?: string;
    cabin?: CabinClass;
    price?: number;
    status?: 'scheduled' | 'boarding' | 'delayed' | 'cancelled';
    template?: {
      airline: string;
      flightNo: string;
      origin: string;
      dest: string;
      depTime: string;
      durationMin: number;
      basePrice: number;
      currency: 'KES' | 'USD';
    };
    destination?: {
      iata: string;
      headline: string;
      blurb: string;
    };
  };

  if (body.action === 'update_fare' && body.flightId && body.cabin && typeof body.price === 'number') {
    const fare = db.fares.find((f) => f.flightId === body.flightId && f.cabin === body.cabin);
    if (!fare) {
      return NextResponse.json(
        { success: false, data: null, error: 'Fare not found.', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }
    fare.price = Math.max(50, body.price);
    recordAuditEvent({
      category: 'admin',
      action: 'FARE_ADJUSTED',
      actorEmail: profile.email,
      metadata: { flightId: body.flightId, cabin: body.cabin, price: fare.price },
    });
    persistDb(db);
    return NextResponse.json({ success: true, data: { fare }, error: null, code: 'OK' });
  }

  if (body.action === 'update_flight_status' && body.flightId && body.status) {
    const fl = db.flights.find((f) => f.id === body.flightId);
    if (!fl) {
      return NextResponse.json(
        { success: false, data: null, error: 'Flight not found.', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }
    fl.status = body.status;
    recordAuditEvent({
      category: 'admin',
      action: 'FLIGHT_STATUS_UPDATED',
      actorEmail: profile.email,
      metadata: { flightNo: fl.flightNo, status: body.status },
    });
    persistDb(db);
    return NextResponse.json({ success: true, data: { flight: fl }, error: null, code: 'OK' });
  }

  if (body.action === 'create_template' && body.template) {
    const t = body.template;
    const originAp = db.airports.find((a) => a.iata === t.origin.toUpperCase());
    const destAp = db.airports.find((a) => a.iata === t.dest.toUpperCase());
    if (!originAp || !destAp) {
      return NextResponse.json(
        { success: false, data: null, error: 'Invalid airport IATA codes.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }
    const scope =
      originAp.countryCode === 'KE' && destAp.countryCode === 'KE' ? 'domestic' : 'international';
    const newTpl = {
      id: `tpl-custom-${Date.now()}`,
      airline: t.airline.toUpperCase(),
      flightNo: t.flightNo.toUpperCase(),
      origin: originAp.iata,
      dest: destAp.iata,
      depTime: t.depTime,
      durationMin: t.durationMin,
      stops: 0,
      aircraft: scope === 'domestic' ? 'E190' : 'B788',
      days: [1, 2, 3, 4, 5, 6, 7],
      scope: scope as 'domestic' | 'international',
      basePrice: t.basePrice,
      currency: t.currency,
      bagKg: 23,
      terminalDep: '1A',
      terminalArr: '1',
      active: true,
    };
    db.templates.unshift(newTpl);
    const expanded = expandTemplatesToFlights([newTpl], db.flights, db.fares, 30);
    db.flights = expanded.flights;
    db.fares = expanded.fares;
    recordAuditEvent({
      category: 'admin',
      action: 'ROUTE_TEMPLATE_CREATED',
      actorEmail: profile.email,
      metadata: { flightNo: newTpl.flightNo, route: `${newTpl.origin}-${newTpl.dest}` },
    });
    persistDb(db);
    return NextResponse.json({ success: true, data: { template: newTpl }, error: null, code: 'CREATED' });
  }

  if (body.action === 'update_destination' && body.destination) {
    const d = db.destinations.find((x) => x.iata === body.destination!.iata.toUpperCase());
    if (!d) {
      return NextResponse.json(
        { success: false, data: null, error: 'Destination not found.', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }
    d.headline = body.destination.headline;
    d.blurb = body.destination.blurb;
    persistDb(db);
    return NextResponse.json({ success: true, data: { destination: d }, error: null, code: 'OK' });
  }

  if (body.action === 'confirm_ticket' && body.bookingId) {
    const booking = db.bookings.find((b) => b.id === body.bookingId);
    if (!booking) {
      return NextResponse.json(
        { success: false, data: null, error: 'Booking not found.', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }
    const confirmed = confirmBookingPayment({
      bookingId: booking.id,
      method: booking.payment?.method ?? 'mpesa',
      amount: booking.total,
      currency: booking.currency,
      phone: booking.contactPhone,
      providerRef: `ADM-${Date.now().toString().slice(-6)}`,
    });
    return NextResponse.json({ success: true, data: { booking: confirmed }, error: null, code: 'OK' });
  }

  if (body.action === 'cancel_refund' && body.bookingId) {
    try {
      const result = cancelBookingInStore({
        bookingId: body.bookingId,
        userId: profile.id,
        isAdmin: true,
      });
      return NextResponse.json({ success: true, data: result, error: null, code: 'OK' });
    } catch (err) {
      return NextResponse.json(
        { success: false, data: null, error: err instanceof Error ? err.message : 'Unable to cancel', code: 'CANCEL_ERROR' },
        { status: 400 }
      );
    }
  }

  if (body.action === 'reassign_seat' && body.bookingId && body.seat) {
    const booking = db.bookings.find((b) => b.id === body.bookingId);
    if (!booking || booking.passengers.length === 0) {
      return NextResponse.json(
        { success: false, data: null, error: 'Booking or passenger not found.', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }
    const cleanSeat = body.seat.toUpperCase().trim().slice(0, 4);
    booking.passengers[0].seat = cleanSeat;
    recordAuditEvent({
      category: 'admin',
      action: 'SEAT_REASSIGNED',
      actorEmail: profile.email,
      bookingId: booking.id,
      pnr: booking.pnr,
      metadata: { seat: cleanSeat },
    });
    persistDb(db);
    return NextResponse.json({ success: true, data: { booking }, error: null, code: 'OK' });
  }

  if (body.action === 'resend_ticket_log' && body.bookingId) {
    const booking = db.bookings.find((b) => b.id === body.bookingId);
    if (!booking) {
      return NextResponse.json(
        { success: false, data: null, error: 'Booking not found.', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }
    const fl = db.flights.find((f) => f.id === booking.flightId);
    db.emailLogs.unshift({
      id: `em-${Date.now().toString().slice(-6)}`,
      bookingId: booking.id,
      toEmail: booking.contactEmail,
      subject: `[Resent] AERIQ E-Ticket ${booking.pnr} · ${fl?.origin ?? ''} -> ${fl?.dest ?? ''}`,
      status: 'sent',
      sentAt: new Date().toISOString(),
    });
    recordAuditEvent({
      category: 'admin',
      action: 'ETICKET_RESENT',
      actorEmail: profile.email,
      bookingId: booking.id,
      pnr: booking.pnr,
    });
    persistDb(db);
    return NextResponse.json({ success: true, data: { booking }, error: null, code: 'OK' });
  }

  return NextResponse.json(
    { success: false, data: null, error: 'Unsupported admin action.', code: 'INVALID_ACTION' },
    { status: 400 }
  );
}
