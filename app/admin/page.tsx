'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { formatMoney } from '@/lib/money';
import type { Booking, Destination, EmailLog, Fare, Flight, Payment, Profile } from '@/lib/types';

interface AdminPayload {
  kpis: {
    totalBookings: number;
    ticketedCount: number;
    revenueKes: number;
    activeFlights: number;
    activeHolds: number;
    usersCount: number;
  };
  bookings: Array<Booking & { flight?: Flight }>;
  flights: Array<Flight & { fares: Fare[] }>;
  payments: Payment[];
  users: Profile[];
  destinations: Destination[];
  emailLogs: EmailLog[];
  fxRate: { rate: number; fetchedAt: string };
}

type AdminTab = 'bookings' | 'flights' | 'payments' | 'users' | 'destinations' | 'emails';

export default function AdminPage() {
  const { profile, showToast } = useAeriq();
  const [tab, setTab] = useState<AdminTab>('bookings');
  const [data, setData] = useState<AdminPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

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

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin', { cache: 'no-store' });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(json.error || 'Admin access required.');
        return;
      }
      setData(json.data);
    } catch {
      setErrorMsg('Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/admin', { cache: 'no-store' })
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
  }, [profile]);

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
      showToast(`FX updated (1 USD = KSh ${json.data.fxRate}), ${json.data.expiredHolds} holds expired`, 'success');
      loadAdmin();
    }
  };

  if (loading) {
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

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'bookings', label: 'Bookings' },
    { id: 'flights', label: 'Flights & Fares' },
    { id: 'payments', label: 'Payments' },
    { id: 'users', label: 'Users' },
    { id: 'destinations', label: 'Destinations' },
    { id: 'emails', label: 'Email Log' },
  ];

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">AERIQ Operations Console</h1>
            <p className="text-xs text-[var(--muted)]">
              Admin: mzeeraiji@gmail.com · 1 USD = KSh {data.fxRate.rate}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={triggerCron}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Run FX & Cron</span>
            </button>
            <a
              href="/api/admin?export=csv"
              download="aeriq-bookings.csv"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0B1F3A] px-4 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </a>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Bookings', val: data.kpis.totalBookings },
            { label: 'Ticketed', val: data.kpis.ticketedCount },
            { label: 'Revenue (KES)', val: formatMoney(data.kpis.revenueKes, 'KES') },
            { label: 'Scheduled Flights', val: data.kpis.activeFlights },
            { label: 'Active Seat Holds', val: data.kpis.activeHolds },
            { label: 'Registered Users', val: data.kpis.usersCount },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
            >
              <p className="text-xs text-[var(--muted)]">{k.label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums">{k.val}</p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-3">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold transition ${
                tab === item.id
                  ? 'bg-[#0B1F3A] text-white dark:bg-[#1E9BFF] dark:text-slate-950'
                  : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {tab === 'bookings' && (
          <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                <tr>
                  <th className="px-4 py-3">PNR</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Passenger / Contact</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="font-mono-code px-4 py-3 font-bold">{b.pnr}</td>
                    <td className="font-mono-code px-4 py-3">
                      {b.flight ? `${b.flight.origin} → ${b.flight.dest}` : b.flightId}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{b.contactEmail}</div>
                      <div className="font-mono-code text-[var(--muted)]">{b.contactPhone}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold uppercase">{b.status}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">
                      {formatMoney(b.total, b.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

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

        {tab === 'payments' && (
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
        )}

        {tab === 'users' && (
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
        )}

        {tab === 'destinations' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.destinations.map((d) => (
              <div
                key={d.iata}
                className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
              >
                <p className="font-mono-code text-xs font-bold text-[#1E9BFF]">
                  {d.iata} · {d.groupName}
                </p>
                <p className="mt-1 font-semibold">{d.headline}</p>
                <p className="mt-1 text-xs text-[var(--muted)]">{d.blurb}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'emails' && (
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
        )}
      </div>
    </AppShell>
  );
}
