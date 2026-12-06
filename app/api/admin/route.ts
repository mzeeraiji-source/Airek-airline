import { NextRequest, NextResponse } from 'next/server';
import { getSessionProfile } from '@/lib/auth';
import { expandTemplatesToFlights, getDb, persistDb } from '@/lib/store';
import { usdToKes } from '@/lib/money';
import type { CabinClass } from '@/lib/types';

export async function GET(req: NextRequest) {
  const profile = await getSessionProfile();
  if (!profile || profile.role !== 'admin') {
    return NextResponse.json(
      { success: false, data: null, error: 'Admin access required.', code: 'FORBIDDEN' },
      { status: 403 }
    );
  }

  const db = getDb();
  const format = new URL(req.url).searchParams.get('export');

  if (format === 'csv') {
    const header = 'PNR,Status,Route,Cabin,Total,Currency,Email,Phone,CreatedAt';
    const rows = db.bookings.map((b) => {
      const fl = db.flights.find((f) => f.id === b.flightId);
      return [
        b.pnr,
        b.status,
        fl ? `${fl.origin}-${fl.dest}` : '',
        b.cabin,
        b.total,
        b.currency,
        b.contactEmail,
        b.contactPhone,
        b.createdAt,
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

  const ticketed = db.bookings.filter((b) => b.status === 'ticketed');
  const revenueKes = ticketed.reduce(
    (sum, b) => sum + (b.currency === 'USD' ? usdToKes(b.total, db.fxRate.rate) : b.total),
    0
  );

  return NextResponse.json({
    success: true,
    data: {
      kpis: {
        totalBookings: db.bookings.length,
        ticketedCount: ticketed.length,
        revenueKes,
        activeFlights: db.flights.length,
        activeHolds: db.seatHolds.length,
        usersCount: db.profiles.length,
      },
      bookings: db.bookings.slice(0, 60).map((b) => ({
        ...b,
        flight: db.flights.find((f) => f.id === b.flightId),
      })),
      templates: db.templates,
      flights: db.flights.slice(0, 60).map((fl) => ({
        ...fl,
        fares: db.fares.filter((fa) => fa.flightId === fl.id),
      })),
      payments: db.payments.slice(0, 60),
      users: db.profiles,
      destinations: db.destinations,
      emailLogs: db.emailLogs.slice(0, 60),
      fxRate: db.fxRate,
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
    action: 'update_fare' | 'update_flight_status' | 'create_template' | 'update_destination';
    flightId?: string;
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

  return NextResponse.json(
    { success: false, data: null, error: 'Unsupported admin action.', code: 'INVALID_ACTION' },
    { status: 400 }
  );
}
