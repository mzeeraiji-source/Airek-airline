'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  Mail,
  Plane,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Star,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import {
  ConversionFunnelChart,
  RevenueTrendChart,
  ShareBreakdownPanel,
} from '@/components/admin/AdminCharts';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { formatMoney } from '@/lib/money';
import type { AdminAnalyticsSummary, TimeframeOption } from '@/lib/analytics';
import type {
  AuditEvent,
  Booking,
  BookingPassenger,
  Destination,
  EmailLog,
  Fare,
  FeedbackLog,
  Flight,
  Payment,
  Profile,
  SearchLog,
} from '@/lib/types';

interface PassengerManifestRow extends BookingPassenger {
  pnr: string;
  bookingStatus: string;
  route: string;
  flightNo: string;
  contactEmail: string;
  contactPhone: string;
  createdAt: string;
}

interface AdminPayload {
  kpis: {
    totalBookings: number;
    ticketedCount: number;
    revenueKes: number;
    activeFlights: number;
    activeHolds: number;
    usersCount: number;
  };
  analytics: AdminAnalyticsSummary;
  bookings: Array<Booking & { flight?: Flight }>;
  passengersManifest: PassengerManifestRow[];
  flights: Array<Flight & { fares: Fare[] }>;
  payments: Payment[];
  searchLogs: SearchLog[];
  auditEvents: AuditEvent[];
  feedbackLogs: FeedbackLog[];
  users: Profile[];
  destinations: Destination[];
  emailLogs: EmailLog[];
  fxRate: { rate: number; fetchedAt: string };
  twaStatus: {
    packageName: string;
    assetLinksPath: string;
    manifestPath: string;
    serviceWorkerPath: string;
    offlineFallbackPath: string;
  };
  deployment?: {
    platform: 'vercel' | 'node';
    environment: 'production' | 'preview' | 'development';
    storageMode: 'vercel_tmp' | 'local_fs';
    appUrl: string;
    region: string | null;
    gitRef: string | null;
    gitCommitSha: string | null;
    integrations: {
      geminiConfigured: boolean;
      darajaConfigured: boolean;
      paystackConfigured: boolean;
      brevoConfigured: boolean;
      supabaseConfigured: boolean;
      cronProtected: boolean;
      sessionSecretConfigured: boolean;
    };
  };
}

type AdminTab =
  | 'analytics'
  | 'bookings'
  | 'passengers'
  | 'flights'
  | 'payments'
  | 'collection'
  | 'users'
  | 'twa';

export default function AdminPage() {
  const { profile, showToast } = useAeriq();
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('30d');
  const [data, setData] = useState<AdminPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Bookings filter & slide-over inspector
  const [bookingSearch, setBookingSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedBooking, setSelectedBooking] = useState<(Booking & { flight?: Flight }) | null>(
    null
  );
  const [seatInput, setSeatInput] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  // Quick flight template creator state
  const [newTpl, setNewTpl] = useState({
    airline: 'KQ',
    flightNo: 'KQ 620',
    origin: 'NBO',
    dest: 'MBA',
    depTime: '14:00',
    durationMin: 65,
    basePrice: 7800,
    currency: 'KES' as 'KES' | 'USD',
  });

  const loadAdmin = useCallback(async (tf: TimeframeOption = timeframe) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin?timeframe=${tf}`, { cache: 'no-store' });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(json.error || 'Admin access required.');
        setData(null);
        return;
      }
      setData(json.data);
    } catch {
      setErrorMsg('Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  }, [timeframe]);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin?timeframe=${timeframe}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        if (!json.success) {
          setErrorMsg(json.error || 'Admin access required.');
          setData(null);
        } else {
          setErrorMsg('');
          setData(json.data);
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Unable to load admin console.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile, timeframe]);

  const filteredBookings = useMemo(() => {
    if (!data) return [];
    const q = bookingSearch.trim().toLowerCase();
    return data.bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      const paxText = b.passengers.map((p) => `${p.firstName} ${p.lastName} ${p.docNumber}`).join(' ');
      const routeText = b.flight ? `${b.flight.origin} ${b.flight.dest} ${b.flight.flightNo}` : '';
      return `${b.pnr} ${b.contactEmail} ${b.contactPhone} ${paxText} ${routeText}`
        .toLowerCase()
        .includes(q);
    });
  }, [data, bookingSearch, statusFilter]);

  const runBookingAction = async (
    action: 'confirm_ticket' | 'cancel_refund' | 'reassign_seat' | 'resend_ticket_log',
    bookingId: string
  ) => {
    setBusyAction(true);
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          bookingId,
          seat: action === 'reassign_seat' ? seatInput : undefined,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast(json.error || 'Action failed', 'error');
        return;
      }
      showToast(
        action === 'confirm_ticket'
          ? 'Booking ticketed and e-ticket queued'
          : action === 'cancel_refund'
            ? 'Booking cancelled and refund logged'
            : action === 'reassign_seat'
              ? `Seat updated to ${seatInput.toUpperCase()}`
              : 'E-ticket dispatch logged',
        'success'
      );
      await loadAdmin(timeframe);
      setSelectedBooking(null);
    } finally {
      setBusyAction(false);
    }
  };

  const updateFare = async (flightId: string, price: number) => {
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_fare', flightId, cabin: 'economy', price }),
    });
    const json = await res.json();
    if (json.success) {
      showToast('Economy fare updated', 'success');
      loadAdmin();
    } else {
      showToast(json.error || 'Update failed', 'error');
    }
  };

  const updateFlightStatus = async (
    flightId: string,
    status: 'scheduled' | 'boarding' | 'delayed' | 'cancelled'
  ) => {
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_flight_status', flightId, status }),
    });
    const json = await res.json();
    if (json.success) {
      showToast(`Flight status set to ${status}`, 'success');
      loadAdmin();
    }
  };

  const createRouteTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_template', template: newTpl }),
    });
    const json = await res.json();
    if (json.success) {
      showToast('New flight schedule generated for 30 days', 'success');
      loadAdmin();
    } else {
      showToast(json.error || 'Could not create schedule', 'error');
    }
  };

  const triggerCron = async () => {
    const res = await fetch('/api/cron');
    const json = await res.json();
    if (json.success) {
      showToast(
        `FX updated (1 USD = KSh ${json.data.fxRate}), ${json.data.expiredHolds} holds expired`,
        'success'
      );
      loadAdmin();
    }
  };

  if (loading && !data) {
    return (
      <AppShell>
        <div className="mx-auto max-w-7xl px-4 py-8">
          <div className="h-64 animate-pulse rounded-2xl bg-[var(--card)]" />
        </div>
      </AppShell>
    );
  }

  if (errorMsg || !data) {
    return (
      <AppShell>
        <div className="mx-auto max-w-lg px-4 py-12 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#F5B301]" />
          <h1 className="font-display mt-3 text-xl font-bold">Admin Console Restricted</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {errorMsg || 'Sign in with mzeeraiji@gmail.com to access operations.'}
          </p>
          <Link
            href="/sign-in?next=/admin"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-[#0B1F3A] px-6 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
          >
            Sign in as Admin
          </Link>
        </div>
      </AppShell>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'bookings', label: 'Bookings & PNR', icon: Ticket },
    { id: 'passengers', label: 'Passengers', icon: Users },
    { id: 'flights', label: 'Flights & Fares', icon: Plane },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'collection', label: 'Data Collection', icon: Database },
    { id: 'users', label: 'Users & Emails', icon: Mail },
    { id: 'twa', label: 'Play Store TWA', icon: Smartphone },
  ];

  const a = data.analytics;

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Console Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">AERIQ Operations & Analytics</h1>
            <p className="text-xs text-[var(--muted)] tabular-nums">
              Admin: mzeeraiji@gmail.com · 1 USD = KSh {data.fxRate.rate} · {data.kpis.activeFlights} active legs
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Timeframe Selector */}
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--card)] p-1">
              {(['7d', '30d', '90d', 'all'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold uppercase transition ${
                    timeframe === tf
                      ? 'bg-[#0B1F3A] text-white dark:bg-[#1E9BFF] dark:text-slate-950'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={triggerCron}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-xs font-semibold transition active:scale-[0.98]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Run FX & Cron</span>
            </button>
            <a
              href="/api/admin?export=bookings_csv"
              download="aeriq-bookings.csv"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0B1F3A] px-3.5 text-xs font-semibold text-white transition active:scale-[0.98] dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Bookings CSV</span>
            </a>
          </div>
        </div>

        {/* Enterprise KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Ticketed Revenue', val: formatMoney(a.kpis.revenueKes, 'KES'), sub: `${a.kpis.ticketedCount} ticketed` },
            { label: 'Total Bookings', val: a.kpis.grossBookings, sub: `${a.kpis.activeHoldsCount} active holds` },
            { label: 'Conversion Rate', val: `${a.kpis.conversionRatePct}%`, sub: `${a.kpis.totalSearches} searches` },
            { label: 'Avg Ticket Value', val: formatMoney(a.kpis.avgOrderKes, 'KES'), sub: `${a.kpis.passengersCarried} pax` },
            { label: 'Ask AERIQ Share', val: `${a.kpis.aiSearchSharePct}%`, sub: `${data.searchLogs.length} logged` },
            { label: 'Traveler Rating', val: `${a.kpis.avgFeedbackRating} / 5`, sub: `${data.feedbackLogs.length} reviews` },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
            >
              <p className="text-xs text-[var(--muted)]">{k.label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums">{k.val}</p>
              <p className="mt-0.5 text-[11px] text-[var(--muted)] tabular-nums">{k.sub}</p>
            </div>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-3">
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-[#0B1F3A] text-white dark:bg-[#1E9BFF] dark:text-slate-950'
                    : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: ANALYTICS */}
        {tab === 'analytics' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <RevenueTrendChart series={a.dailySeries} />
              </div>
              <div className="lg:col-span-5">
                <ConversionFunnelChart steps={a.funnel} />
              </div>
            </div>

            <ShareBreakdownPanel
              paymentMethods={a.paymentMethods}
              cabinMix={a.cabinMix}
              docBreakdown={a.documentBreakdown}
            />

            {/* Top Routes Leaderboard */}
            <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
                <h3 className="font-display text-sm font-bold">Top Kenyan & Global Corridors</h3>
                <a
                  href="/api/admin?export=analytics_json"
                  download="aeriq-analytics-summary.json"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E9BFF] hover:underline"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Analytics JSON</span>
                </a>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3">Corridor</th>
                    <th className="px-4 py-3 text-right">Searches</th>
                    <th className="px-4 py-3 text-right">Bookings</th>
                    <th className="px-4 py-3 text-right">Ticketed</th>
                    <th className="px-4 py-3 text-right">Avg Ticket</th>
                    <th className="px-4 py-3 text-right">Revenue (KES)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {a.topRoutes.map((r) => (
                    <tr key={r.route}>
                      <td className="font-mono-code px-4 py-3 font-bold">{r.route}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.searchesCount}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.bookingsCount}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.ticketedCount}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {r.avgTicketKes > 0 ? formatMoney(r.avgTicketKes, 'KES') : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {formatMoney(r.revenueKes, 'KES')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: BOOKINGS & PNR MANAGEMENT */}
        {tab === 'bookings' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  placeholder="Search by PNR, passenger name, phone, email, or route..."
                  className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter booking status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-[var(--border)] bg-slate-50 px-3 text-xs font-semibold dark:bg-slate-900"
                >
                  <option value="all">All Statuses</option>
                  <option value="ticketed">Ticketed</option>
                  <option value="held">Held</option>
                  <option value="draft">Draft</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="expired">Expired</option>
                </select>
                <a
                  href="/api/admin?export=bookings_csv"
                  download="aeriq-bookings.csv"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 text-xs font-semibold hover:border-[#1E9BFF]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </a>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3">PNR</th>
                    <th className="px-4 py-3">Route & Cabin</th>
                    <th className="px-4 py-3">Passenger / Contact</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="font-mono-code px-4 py-3 font-bold">{b.pnr}</td>
                      <td className="px-4 py-3">
                        <div className="font-mono-code font-semibold">
                          {b.flight ? `${b.flight.origin} → ${b.flight.dest}` : b.flightId}
                        </div>
                        <div className="text-[11px] capitalize text-[var(--muted)]">
                          {b.cabin} · {b.passengers[0]?.seat ? `Seat ${b.passengers[0].seat}` : 'No seat'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          {b.passengers[0]
                            ? `${b.passengers[0].firstName} ${b.passengers[0].lastName}`
                            : b.contactEmail}
                        </div>
                        <div className="font-mono-code text-[var(--muted)]">
                          {b.contactEmail} · {b.contactPhone}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold uppercase">{b.status}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {formatMoney(b.total, b.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBooking(b);
                            setSeatInput(b.passengers[0]?.seat || '');
                          }}
                          className="min-h-[34px] rounded-lg border border-[var(--border)] px-3 text-xs font-semibold hover:border-[#1E9BFF]"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: PASSENGERS MANIFEST & LEADS */}
        {tab === 'passengers' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--muted)]">
                Collected passenger travel documents, seat assignments, and verified phone contacts.
              </p>
              <a
                href="/api/admin?export=passengers_csv"
                download="aeriq-passengers-manifest.csv"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-3.5 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Manifest CSV</span>
              </a>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3">Passenger</th>
                    <th className="px-4 py-3">PNR & Route</th>
                    <th className="px-4 py-3">Document</th>
                    <th className="px-4 py-3">Seat</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.passengersManifest.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-semibold">
                        {p.title} {p.firstName} {p.lastName}
                      </td>
                      <td className="font-mono-code px-4 py-3">
                        {p.pnr} · {p.route}
                      </td>
                      <td className="font-mono-code px-4 py-3">
                        {p.nationality} · {p.docType.toUpperCase()} {p.docNumber}
                      </td>
                      <td className="font-mono-code px-4 py-3 font-semibold">{p.seat || '—'}</td>
                      <td className="px-4 py-3">
                        <div>{p.contactEmail}</div>
                        <div className="font-mono-code text-[var(--muted)]">{p.contactPhone}</div>
                      </td>
                      <td className="px-4 py-3 font-semibold uppercase">{p.bookingStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: FLIGHTS & FARES */}
        {tab === 'flights' && (
          <div className="space-y-6">
            <form
              onSubmit={createRouteTemplate}
              className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:grid-cols-4 lg:grid-cols-8 lg:items-end"
            >
              <div>
                <label className="mb-1 block text-[11px] text-[var(--muted)]">Airline</label>
                <input
                  value={newTpl.airline}
                  onChange={(e) => setNewTpl({ ...newTpl, airline: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-[var(--border)] bg-slate-50 px-2.5 text-xs uppercase dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--muted)]">Flight No</label>
                <input
                  value={newTpl.flightNo}
                  onChange={(e) => setNewTpl({ ...newTpl, flightNo: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-[var(--border)] bg-slate-50 px-2.5 text-xs uppercase dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--muted)]">Origin</label>
                <input
                  value={newTpl.origin}
                  onChange={(e) => setNewTpl({ ...newTpl, origin: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-[var(--border)] bg-slate-50 px-2.5 text-xs uppercase dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--muted)]">Dest</label>
                <input
                  value={newTpl.dest}
                  onChange={(e) => setNewTpl({ ...newTpl, dest: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-[var(--border)] bg-slate-50 px-2.5 text-xs uppercase dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--muted)]">Dep EAT</label>
                <input
                  value={newTpl.depTime}
                  onChange={(e) => setNewTpl({ ...newTpl, depTime: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-[var(--border)] bg-slate-50 px-2.5 text-xs dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--muted)]">Base Price</label>
                <input
                  type="number"
                  value={newTpl.basePrice}
                  onChange={(e) => setNewTpl({ ...newTpl, basePrice: Number(e.target.value) })}
                  className="min-h-[40px] w-full rounded-lg border border-[var(--border)] bg-slate-50 px-2.5 text-xs dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--muted)]">Currency</label>
                <select
                  value={newTpl.currency}
                  onChange={(e) => setNewTpl({ ...newTpl, currency: e.target.value as 'KES' | 'USD' })}
                  className="min-h-[40px] w-full rounded-lg border border-[var(--border)] bg-slate-50 px-2 text-xs dark:bg-slate-900"
                >
                  <option value="KES">KES</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              <button
                type="submit"
                className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-[#0B1F3A] px-3 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Flight</span>
              </button>
            </form>

            <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3">Flight</th>
                    <th className="px-4 py-3">Route</th>
                    <th className="px-4 py-3">Departure (EAT)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Economy Fare</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.flights.slice(0, 25).map((fl) => {
                    const econ = fl.fares.find((f) => f.cabin === 'economy');
                    return (
                      <tr key={fl.id}>
                        <td className="font-mono-code px-4 py-3 font-semibold">{fl.flightNo}</td>
                        <td className="font-mono-code px-4 py-3">
                          {fl.origin} → {fl.dest}
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          {new Date(fl.depAt).toLocaleString('en-KE', {
                            timeZone: 'Africa/Nairobi',
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Status for ${fl.flightNo}`}
                            value={fl.status}
                            onChange={(e) =>
                              updateFlightStatus(
                                fl.id,
                                e.target.value as 'scheduled' | 'boarding' | 'delayed' | 'cancelled'
                              )
                            }
                            className="rounded-lg border border-[var(--border)] bg-slate-50 px-2 py-1 text-xs dark:bg-slate-900"
                          >
                            <option value="scheduled">scheduled</option>
                            <option value="boarding">boarding</option>
                            <option value="delayed">delayed</option>
                            <option value="cancelled">cancelled</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {econ && (
                            <button
                              type="button"
                              onClick={() => updateFare(fl.id, econ.price + (econ.currency === 'KES' ? 500 : 10))}
                              className="font-mono-code rounded-lg border border-[var(--border)] px-2.5 py-1 font-semibold tabular-nums hover:border-[#1E9BFF]"
                              title="Click to adjust fare upward"
                            >
                              {formatMoney(econ.price, econ.currency)} (+adjust)
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: PAYMENTS */}
        {tab === 'payments' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <a
                href="/api/admin?export=payments_csv"
                download="aeriq-payments.csv"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-3.5 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Payments CSV</span>
              </a>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Receipt / Ref</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-semibold uppercase">{p.method}</td>
                      <td className="font-mono-code px-4 py-3">
                        {p.mpesaReceipt || p.providerRef || p.mpesaCheckoutId || '—'}
                      </td>
                      <td className="font-mono-code px-4 py-3">{p.phone || '—'}</td>
                      <td className="px-4 py-3 font-semibold uppercase">{p.status}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {formatMoney(p.amount, p.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: ALL DATA COLLECTION (SEARCH LOGS, AUDIT EVENTS, FEEDBACK) */}
        {tab === 'collection' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold">Collected Search Queries & Funnel Events</h2>
                <p className="text-xs text-[var(--muted)]">
                  Every flight search, Ask AERIQ AI prompt, 3D Globe pick, seat hold, and traveler feedback entry.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href="/api/admin?export=searches_csv"
                  download="aeriq-search-logs.csv"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-semibold hover:border-[#1E9BFF]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Searches CSV</span>
                </a>
                <a
                  href="/api/admin?export=analytics_json"
                  download="aeriq-analytics-summary.json"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-3 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Analytics JSON</span>
                </a>
              </div>
            </div>

            {/* Search Logs Table */}
            <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
              <div className="border-b border-[var(--border)] px-4 py-3 text-xs font-bold">
                Flight Search Telemetry ({data.searchLogs.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3">Corridor</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Cabin & Pax</th>
                    <th className="px-4 py-3">AI / Prompt Text</th>
                    <th className="px-4 py-3 text-right">Results</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.searchLogs.slice(0, 30).map((s) => (
                    <tr key={s.id}>
                      <td className="font-mono-code px-4 py-3 font-bold">
                        {s.origin} → {s.dest}
                      </td>
                      <td className="px-4 py-3 font-semibold uppercase">{s.source}</td>
                      <td className="px-4 py-3 capitalize">
                        {s.cabin} · {s.passengersCount} pax
                      </td>
                      <td className="px-4 py-3 text-[var(--muted)]">{s.queryText || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono-code tabular-nums">{s.resultsCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Traveler Feedback Logs */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                <h3 className="font-display text-sm font-bold">
                  Traveler Feedback & Route Requests ({data.feedbackLogs.length})
                </h3>
                <div className="mt-3 space-y-3">
                  {data.feedbackLogs.map((fb) => (
                    <div key={fb.id} className="rounded-xl border border-[var(--border)] p-3.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{fb.userEmail}</span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#F5B301] tabular-nums">
                          <Star className="h-3.5 w-3.5 fill-[#F5B301]" />
                          {fb.rating}/5
                        </span>
                      </div>
                      <p className="mt-1.5 text-[var(--text)]">{fb.message}</p>
                      <p className="mt-1.5 font-mono-code text-[11px] uppercase text-[var(--muted)]">
                        {fb.topic} · {fb.platform}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* System Audit Trail */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#1E9BFF]" />
                  <h3 className="font-display text-sm font-bold">
                    Audit & Funnel Activity Log ({data.auditEvents.length})
                  </h3>
                </div>
                <div className="mt-3 max-h-96 space-y-2.5 overflow-y-auto pr-1">
                  {data.auditEvents.slice(0, 30).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-mono-code font-semibold">{ev.action}</p>
                        <p className="text-[11px] text-[var(--muted)]">
                          {ev.pnr ? `PNR ${ev.pnr} · ` : ''}
                          {ev.actorEmail || 'system'}
                        </p>
                      </div>
                      <span className="font-mono-code shrink-0 text-[11px] text-[var(--muted)] tabular-nums">
                        {new Date(ev.createdAt).toLocaleTimeString('en-KE', {
                          timeZone: 'Africa/Nairobi',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: USERS & EMAILS */}
        {tab === 'users' && (
          <div className="space-y-6">
            <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Prefs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-semibold">{u.fullName}</td>
                      <td className="px-4 py-3">{u.email}</td>
                      <td className="font-mono-code px-4 py-3">{u.phone}</td>
                      <td className="px-4 py-3 font-semibold uppercase">{u.role}</td>
                      <td className="px-4 py-3">
                        {u.lang.toUpperCase()} · {u.currency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3">Recipient</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Sent At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.emailLogs.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-3 font-medium">{e.toEmail}</td>
                      <td className="px-4 py-3">{e.subject}</td>
                      <td className="px-4 py-3 font-semibold uppercase text-[#16A34A]">{e.status}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {new Date(e.sentAt).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 8: ANDROID TWA & VERCEL / GITHUB HOSTING */}
        {tab === 'twa' && (
          <div className="space-y-5">
            {data.deployment && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold">
                      GitHub & Vercel Next.js Hosting
                    </h2>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Runtime deployment diagnostics, serverless storage mode, and environment integration checks.
                    </p>
                  </div>
                  <span className="font-mono-code rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold uppercase dark:bg-slate-800">
                    {data.deployment.platform} · {data.deployment.environment}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-[var(--border)] p-3">
                    <p className="text-[var(--muted)]">Active Origin URL</p>
                    <p className="font-mono-code mt-1 truncate font-semibold">{data.deployment.appUrl}</p>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] p-3">
                    <p className="text-[var(--muted)]">Serverless Storage</p>
                    <p className="font-mono-code mt-1 font-semibold">
                      {data.deployment.storageMode === 'vercel_tmp' ? '/tmp/aeriq-ke-data' : '.data/aeriq-db.json'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] p-3">
                    <p className="text-[var(--muted)]">Git Branch / Commit</p>
                    <p className="font-mono-code mt-1 font-semibold">
                      {data.deployment.gitRef || 'local'} {data.deployment.gitCommitSha ? `(${data.deployment.gitCommitSha})` : ''}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] p-3">
                    <p className="text-[var(--muted)]">Cron & Health</p>
                    <p className="font-mono-code mt-1 font-semibold">/api/cron · /api/health</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  {[
                    { label: 'Gemini AI Key', ok: data.deployment.integrations.geminiConfigured },
                    { label: 'M-Pesa Daraja', ok: data.deployment.integrations.darajaConfigured },
                    { label: 'Session Secret', ok: data.deployment.integrations.sessionSecretConfigured },
                    { label: 'Cron Secret', ok: data.deployment.integrations.cronProtected },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-2"
                    >
                      <span>{item.label}</span>
                      <span
                        className={`font-semibold ${
                          item.ok ? 'text-[#16A34A]' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.ok ? 'Set' : 'Sandbox'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                <h2 className="font-display text-base font-bold">Android Trusted Web Activity (TWA)</h2>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Pre-configured for Google Play Store APK/AAB packaging via Bubblewrap or PWABuilder.
                </p>
                <div className="mt-4 space-y-2.5 text-xs">
                  {[
                    { label: 'Android Package ID', value: data.twaStatus.packageName },
                    { label: 'Digital Asset Links', value: data.twaStatus.assetLinksPath },
                    { label: 'Web App Manifest', value: data.twaStatus.manifestPath },
                    { label: 'Service Worker (v2)', value: data.twaStatus.serviceWorkerPath },
                    { label: 'Offline Fallback Page', value: data.twaStatus.offlineFallbackPath },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3.5 py-2.5"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                        {row.label}
                      </span>
                      <span className="font-mono-code text-[var(--muted)]">{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                <h2 className="font-display text-base font-bold">Google Play Release Steps</h2>
                <ol className="mt-3 space-y-2.5 text-xs text-[var(--muted)]">
                  <li>
                    1. Run <code className="font-mono-code text-[var(--text)]">npx @bubblewrap/cli init --manifest https://your-domain/manifest.webmanifest</code> using package <strong className="text-[var(--text)]">ke.aeriq.app</strong>.
                  </li>
                  <li>
                    2. Build signed release bundle with <code className="font-mono-code text-[var(--text)]">npx @bubblewrap/cli build</code> to produce the Play Store <strong className="text-[var(--text)]">.aab</strong> file.
                  </li>
                  <li>
                    3. Replace the SHA-256 fingerprint in <code className="font-mono-code text-[var(--text)]">public/.well-known/assetlinks.json</code> with your Play App Signing certificate fingerprint so Android opens AERIQ full-screen without browser bars.
                  </li>
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Booking Operations Drawer */}
      {selectedBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Manage Booking ${selectedBooking.pnr}`}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
        >
          <div className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-[var(--border)] bg-[var(--card)] p-6 shadow-2xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
                <div>
                  <p className="font-mono-code text-xs font-bold text-[#1E9BFF]">
                    PNR {selectedBooking.pnr}
                  </p>
                  <h2 className="font-display text-lg font-bold">
                    {selectedBooking.flight
                      ? `${selectedBooking.flight.origin} → ${selectedBooking.flight.dest}`
                      : selectedBooking.flightId}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close booking drawer"
                  onClick={() => setSelectedBooking(null)}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-xl border border-[var(--border)] p-4 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Status</span>
                  <span className="font-bold uppercase">{selectedBooking.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Cabin</span>
                  <span className="capitalize font-semibold">{selectedBooking.cabin}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Total</span>
                  <span className="font-bold tabular-nums">
                    {formatMoney(selectedBooking.total, selectedBooking.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Contact</span>
                  <span>{selectedBooking.contactEmail}</span>
                </div>
                {selectedBooking.payment?.mpesaReceipt && (
                  <div className="flex justify-between">
                    <span className="text-[var(--muted)]">M-Pesa Receipt</span>
                    <span className="font-mono-code font-bold text-[#16A34A]">
                      {selectedBooking.payment.mpesaReceipt}
                    </span>
                  </div>
                )}
              </div>

              {/* Passengers */}
              <div>
                <h3 className="text-xs font-bold uppercase text-[var(--muted)]">Passengers</h3>
                <div className="mt-2 space-y-2">
                  {selectedBooking.passengers.map((p) => (
                    <div key={p.id} className="rounded-xl border border-[var(--border)] p-3 text-xs">
                      <p className="font-semibold">
                        {p.title} {p.firstName} {p.lastName}
                      </p>
                      <p className="font-mono-code text-[var(--muted)]">
                        {p.docType.toUpperCase()} {p.docNumber} · Seat {p.seat || 'Unassigned'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Reassign Seat */}
              {selectedBooking.passengers.length > 0 && (
                <div className="rounded-xl border border-[var(--border)] p-3.5">
                  <label htmlFor="admin-seat-input" className="block text-xs font-semibold">
                    Reassign Seat
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id="admin-seat-input"
                      value={seatInput}
                      onChange={(e) => setSeatInput(e.target.value)}
                      placeholder="e.g. 4A"
                      className="font-mono-code min-h-[40px] flex-1 rounded-lg border border-[var(--border)] bg-slate-50 px-3 text-xs uppercase dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={busyAction || !seatInput.trim()}
                      onClick={() => runBookingAction('reassign_seat', selectedBooking.id)}
                      className="min-h-[40px] rounded-lg bg-[#0B1F3A] px-3.5 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
                    >
                      Save Seat
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 space-y-2.5 border-t border-[var(--border)] pt-4">
              {selectedBooking.status !== 'ticketed' && selectedBooking.status !== 'cancelled' && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => runBookingAction('confirm_ticket', selectedBooking.id)}
                  className="min-h-[44px] w-full rounded-xl bg-[#16A34A] text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Confirm & Issue E-Ticket
                </button>
              )}
              <button
                type="button"
                disabled={busyAction}
                onClick={() => runBookingAction('resend_ticket_log', selectedBooking.id)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] text-xs font-semibold hover:border-[#1E9BFF]"
              >
                Log E-Ticket Resend Email
              </button>
              {selectedBooking.status !== 'cancelled' && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => runBookingAction('cancel_refund', selectedBooking.id)}
                  className="min-h-[44px] w-full rounded-xl border border-red-300 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/30"
                >
                  Cancel & Compute Refund
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
