'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AlertCircle, ShieldCheck, UserCheck } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { BookingStepper } from '@/components/booking/BookingStepper';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { lookupVisaRule } from '@/lib/visa';
import type { Airport, Booking, Flight } from '@/lib/types';

interface PassengerFormState {
  title: 'Mr' | 'Ms' | 'Mrs' | 'Dr';
  firstName: string;
  lastName: string;
  dob: string;
  nationality: string;
  docType: 'id' | 'passport';
  docNumber: string;
  savePassenger: boolean;
}

export default function PassengersPage() {
  const params = useParams<{ bookingId: string }>();
  const router = useRouter();
  const { savedPassengers, showToast } = useAeriq();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [destAirport, setDestAirport] = useState<Airport | null>(null);
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [forms, setForms] = useState<PassengerFormState[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    fetch(`/api/bookings/${params.bookingId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) {
          setErrorMsg(json.error || 'Could not load booking.');
          return;
        }
        const bk: Booking = json.data.booking;
        const fl: Flight = json.data.flightDetails.flight;
        const dest: Airport = json.data.flightDetails.dest;
        setBooking(bk);
        setFlight(fl);
        setDestAirport(dest);
        setContactEmail(bk.contactEmail);
        setContactPhone(bk.contactPhone.startsWith('254') ? `+${bk.contactPhone}` : bk.contactPhone);

        const totalPax = Math.max(1, bk.adults + bk.children + bk.infants);
        const initialForms: PassengerFormState[] = Array.from({ length: totalPax }).map((_, idx) => {
          const existing = bk.passengers[idx];
          if (existing) {
            return {
              title: existing.title,
              firstName: existing.firstName,
              lastName: existing.lastName,
              dob: existing.dob,
              nationality: existing.nationality,
              docType: fl.scope === 'international' ? 'passport' : existing.docType,
              docNumber: existing.docNumber,
              savePassenger: false,
            };
          }
          return {
            title: 'Mr',
            firstName: '',
            lastName: '',
            dob: '1994-05-15',
            nationality: 'KE',
            docType: fl.scope === 'international' ? 'passport' : 'id',
            docNumber: '',
            savePassenger: true,
          };
        });
        setForms(initialForms);
      })
      .finally(() => setLoading(false));
  }, [params.bookingId]);

  const applySavedPassenger = (idx: number, spId: string) => {
    const sp = savedPassengers.find((x) => x.id === spId);
    if (!sp) return;
    setForms((prev) =>
      prev.map((f, i) =>
        i === idx
          ? {
              ...f,
              title: sp.title,
              firstName: sp.firstName,
              lastName: sp.lastName,
              dob: sp.dob,
              nationality: sp.nationality,
              docType: flight?.scope === 'international' ? 'passport' : sp.docType,
              docNumber: sp.docNumber,
            }
          : f
      )
    );
  };

  const updateField = <K extends keyof PassengerFormState>(
    idx: number,
    key: K,
    value: PassengerFormState[K]
  ) => {
    setForms((prev) => prev.map((f, i) => (i === idx ? { ...f, [key]: value } : f)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/bookings/${params.bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactEmail,
          contactPhone,
          passengers: forms,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(json.error || 'Please check passenger details');
        return;
      }
      showToast('Passenger details saved', 'success');
      router.push(`/book/${params.bookingId}/seats`);
    } catch {
      setErrorMsg('Network error saving passengers.');
    } finally {
      setSubmitting(false);
    }
  };

  const primaryNationality = forms[0]?.nationality || 'KE';
  const visaInfo = destAirport ? lookupVisaRule(primaryNationality, destAirport.countryCode) : null;

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <BookingStepper bookingId={params.bookingId} currentStep={1} />

        {loading ? (
          <div className="h-72 animate-pulse rounded-2xl bg-[var(--card)]" />
        ) : !booking || !flight ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
            {errorMsg || 'Booking session not found.'}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold">Passenger Details</h1>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Names must match your {flight.scope === 'international' ? 'Passport' : 'Kenyan ID or Passport'} exactly.
              </p>
            </div>

            {visaInfo && (
              <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-xs dark:border-sky-900 dark:bg-sky-950/30">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1E9BFF]" />
                <div>
                  <p className="font-semibold text-[#0B1F3A] dark:text-sky-100">
                    Entry Notice: {visaInfo.requirement}
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{visaInfo.note}</p>
                </div>
              </div>
            )}

            {forms.map((pax, idx) => (
              <div
                key={idx}
                className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold">Passenger {idx + 1}</h2>
                  {savedPassengers.length > 0 && (
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-[#1E9BFF]" />
                      <select
                        aria-label={`Fill saved passenger ${idx + 1}`}
                        onChange={(e) => applySavedPassenger(idx, e.target.value)}
                        defaultValue=""
                        className="min-h-[38px] rounded-xl border border-[var(--border)] bg-slate-50 px-2.5 text-xs dark:bg-slate-900"
                      >
                        <option value="" disabled>
                          Autofill saved traveler...
                        </option>
                        {savedPassengers.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.title} {sp.firstName} {sp.lastName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Title chips */}
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Title</span>
                  <div className="flex flex-wrap gap-2">
                    {(['Mr', 'Ms', 'Mrs', 'Dr'] as const).map((title) => (
                      <button
                        key={title}
                        type="button"
                        onClick={() => updateField(idx, 'title', title)}
                        className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold transition ${
                          pax.title === title
                            ? 'bg-[#0B1F3A] text-white dark:bg-[#1E9BFF] dark:text-slate-950'
                            : 'border border-[var(--border)] bg-slate-50 dark:bg-slate-900'
                        }`}
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`fn-${idx}`} className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      First name
                    </label>
                    <input
                      id={`fn-${idx}`}
                      required
                      value={pax.firstName}
                      onChange={(e) => updateField(idx, 'firstName', e.target.value)}
                      placeholder="Amina"
                      className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor={`ln-${idx}`} className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      Last name
                    </label>
                    <input
                      id={`ln-${idx}`}
                      required
                      value={pax.lastName}
                      onChange={(e) => updateField(idx, 'lastName', e.target.value)}
                      placeholder="Wanjiku"
                      className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`dob-${idx}`} className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      Date of birth
                    </label>
                    <input
                      id={`dob-${idx}`}
                      type="date"
                      required
                      value={pax.dob}
                      onChange={(e) => updateField(idx, 'dob', e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor={`nat-${idx}`} className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      Nationality
                    </label>
                    <select
                      id={`nat-${idx}`}
                      value={pax.nationality}
                      onChange={(e) => updateField(idx, 'nationality', e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                    >
                      <option value="KE">Kenya (KE)</option>
                      <option value="UG">Uganda (UG)</option>
                      <option value="TZ">Tanzania (TZ)</option>
                      <option value="RW">Rwanda (RW)</option>
                      <option value="ET">Ethiopia (ET)</option>
                      <option value="GB">United Kingdom (GB)</option>
                      <option value="US">United States (US)</option>
                      <option value="AE">United Arab Emirates (AE)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`doctype-${idx}`} className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      Document type
                    </label>
                    <select
                      id={`doctype-${idx}`}
                      value={pax.docType}
                      disabled={flight.scope === 'international'}
                      onChange={(e) => updateField(idx, 'docType', e.target.value as 'id' | 'passport')}
                      className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] disabled:opacity-75 dark:bg-slate-900"
                    >
                      {flight.scope === 'domestic' && <option value="id">Kenyan National ID</option>}
                      <option value="passport">Passport</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`docnum-${idx}`} className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      {pax.docType === 'passport' ? 'Passport number' : 'National ID number'}
                    </label>
                    <input
                      id={`docnum-${idx}`}
                      required
                      value={pax.docNumber}
                      onChange={(e) => updateField(idx, 'docNumber', e.target.value)}
                      placeholder={pax.docType === 'passport' ? 'AK0948212' : '32456789'}
                      className="font-mono-code min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm uppercase outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={pax.savePassenger}
                    onChange={(e) => updateField(idx, 'savePassenger', e.target.checked)}
                    className="h-4 w-4 rounded accent-[#1E9BFF]"
                  />
                  <span>Save traveler details to my AERIQ profile</span>
                </label>
              </div>
            ))}

            {/* Contact Info */}
            <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <h2 className="text-base font-bold">E-Ticket & M-Pesa Contact</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-email" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                    Contact email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="contact-phone" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                    Kenyan mobile (+254 / 07xx / 01xx)
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+254781037456"
                    className="font-mono-code min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                  />
                </div>
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 p-3.5 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[50px] w-full rounded-2xl bg-[#0B1F3A] text-sm font-semibold text-white shadow-sm transition hover:bg-[#12315C] disabled:opacity-50 dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              {submitting ? 'Saving...' : 'Continue to seats'}
            </button>
          </form>
        )}
      </div>
    </AppShell>
  );
}
