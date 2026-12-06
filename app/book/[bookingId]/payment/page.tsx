'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Building2, CheckCircle2, CreditCard, Lock, Smartphone, X } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { BookingStepper } from '@/components/booking/BookingStepper';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { formatMoney, usdToKes } from '@/lib/money';
import type { Booking, CurrencyCode, Flight, PayMethod } from '@/lib/types';

export default function PaymentPage() {
  const params = useParams<{ bookingId: string }>();
  const router = useRouter();
  const { showToast } = useAeriq();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [fxRate, setFxRate] = useState(129);
  const [payCurrency, setPayCurrency] = useState<CurrencyCode>('KES');
  const [method, setMethod] = useState<PayMethod>('mpesa');
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [bankRef, setBankRef] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [stkSheetOpen, setStkSheetOpen] = useState(false);
  const [stkCheckoutId, setStkCheckoutId] = useState('');
  const [stkMessage, setStkMessage] = useState('');
  const [stkStatus, setStkStatus] = useState<'waiting' | 'processing' | 'confirmed'>('waiting');
  const [processingModal, setProcessingModal] = useState<'idle' | 'processing' | 'success'>('idle');

  useEffect(() => {
    fetch(`/api/bookings/${params.bookingId}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          const bk: Booking = json.data.booking;
          setBooking(bk);
          setFlight(json.data.flightDetails.flight);
          setFxRate(json.data.fxRate || 129);
          setPayCurrency(bk.currency);
          setMpesaPhone(bk.contactPhone.startsWith('254') ? `+${bk.contactPhone}` : bk.contactPhone);
          if (bk.status === 'ticketed') {
            router.replace(`/book/${bk.id}/confirmed`);
          }
        }
      })
      .finally(() => setLoading(false));
  }, [params.bookingId, router]);

  const handleMpesaPay = async () => {
    if (!booking) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/payments/mpesa/stk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId: booking.id, phone: mpesaPhone }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast(json.error || 'Could not initiate M-Pesa STK Push', 'error');
        return;
      }
      setStkCheckoutId(json.data.checkoutRequestId);
      setStkMessage(json.data.customerMessage);
      setStkStatus('waiting');
      setStkSheetOpen(true);
    } catch {
      showToast('Network error reaching Daraja M-Pesa.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmSandboxMpesa = async () => {
    if (!stkCheckoutId || !booking) return;
    setSubmitting(true);
    setStkStatus('processing');
    try {
      const res = await fetch('/api/payments/mpesa/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkoutRequestId: stkCheckoutId, ResultCode: 0 }),
      });
      const json = await res.json();
      if (!json.success) {
        setStkStatus('waiting');
        showToast(json.error || 'Payment confirmation failed', 'error');
        return;
      }
      setStkStatus('confirmed');
      showToast('Payment successful! Issuing boarding pass...', 'success');
      setTimeout(() => {
        router.push(`/book/${booking.id}/confirmed`);
      }, 650);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtherPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setSubmitting(true);
    setProcessingModal('processing');
    try {
      const res = await fetch('/api/payments/card/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: booking.id,
          method,
          phone: mpesaPhone,
          reference: method === 'bank' ? bankRef : cardNumber.slice(-4),
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setProcessingModal('idle');
        showToast(json.error || 'Payment failed', 'error');
        return;
      }
      setProcessingModal('success');
      setTimeout(() => {
        router.push(`/book/${booking.id}/confirmed`);
      }, 650);
    } catch {
      setProcessingModal('idle');
      showToast('Network error processing payment.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !booking || !flight) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl px-4 py-8">
          <div className="h-72 animate-pulse rounded-2xl bg-[var(--card)]" />
        </div>
      </AppShell>
    );
  }

  const kesTotal =
    booking.currency === 'USD' ? usdToKes(booking.total, fxRate) : Math.round(booking.total);
  const usdTotal =
    booking.currency === 'KES' ? Math.max(1, Math.round(booking.total / fxRate)) : booking.total;
  const shownTotal = payCurrency === 'KES' ? kesTotal : usdTotal;

  const paymentMethods: Array<{
    id: PayMethod;
    title: string;
    subtitle: string;
    icon: typeof Smartphone;
    accent: string;
  }> = [
    {
      id: 'mpesa',
      title: 'M-Pesa STK Push',
      subtitle: 'Instant PIN prompt · Paybill 174379',
      icon: Smartphone,
      accent: 'text-[#16A34A] bg-emerald-50 dark:bg-emerald-950/40',
    },
    {
      id: 'card',
      title: 'Debit / Credit card',
      subtitle: 'Visa, Mastercard, Verve · Paystack Test',
      icon: CreditCard,
      accent: 'text-[#1E9BFF] bg-sky-50 dark:bg-sky-950/40',
    },
    {
      id: 'airtel',
      title: 'Airtel Money Kenya',
      subtitle: 'Fast mobile wallet transfer',
      icon: Smartphone,
      accent: 'text-red-600 bg-red-50 dark:bg-red-950/40',
    },
    {
      id: 'bank',
      title: 'Bank transfer / PesaLink',
      subtitle: 'KCB Meru Branch · Instant ref',
      icon: Building2,
      accent: 'text-[#0B1F3A] bg-slate-100 dark:text-sky-200 dark:bg-slate-800',
    },
  ];

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <BookingStepper bookingId={booking.id} currentStep={3} />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Trip Summary (top on mobile, right aside on desktop) */}
          <aside className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 lg:order-2 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">
                {flight.origin} → {flight.dest}
              </h2>
              <span className="font-mono-code rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold dark:bg-slate-800">
                PNR {booking.pnr}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {flight.flightNo} · {booking.adults + booking.children + booking.infants} pax ·{' '}
              <span className="capitalize">{booking.cabin}</span>
            </p>

            <div className="mt-4 space-y-2.5 border-t border-[var(--border)] pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--muted)]">Base fare ({booking.cabin})</span>
                <span className="tabular-nums font-medium">
                  {formatMoney(booking.subtotal, booking.currency)}
                </span>
              </div>
              {booking.addonsTotal > 0 && (
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Add-ons</span>
                  <span className="tabular-nums font-medium">
                    {formatMoney(booking.addonsTotal, booking.currency)}
                  </span>
                </div>
              )}
              {booking.seatsTotal > 0 && (
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Seat selection</span>
                  <span className="tabular-nums font-medium">
                    {formatMoney(booking.seatsTotal, booking.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[var(--muted)]">Taxes & KAA fees</span>
                <span className="tabular-nums font-medium">
                  {formatMoney(booking.taxes, booking.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--border)] pt-3 text-base font-bold">
                <span>Total</span>
                <div className="text-right">
                  <span className="tabular-nums">{formatMoney(shownTotal, payCurrency)}</span>
                  {payCurrency === 'USD' && (
                    <span className="block text-xs font-normal text-[var(--muted)] tabular-nums">
                      ≈ {formatMoney(kesTotal, 'KES')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </aside>

          {/* Payment Controls */}
          <div className="space-y-5 lg:order-1 lg:col-span-7">
            <div>
              <h1 className="font-display text-2xl font-bold">Payment</h1>
              <p className="text-xs text-[var(--muted)]">Review & pay securely</p>
            </div>

            {/* Pay In Currency Cards matching video */}
            <div>
              <p className="mb-2 text-xs font-semibold text-[var(--muted)]">Pay in</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPayCurrency('KES')}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    payCurrency === 'KES'
                      ? 'border-[#1E9BFF] bg-[#1E9BFF]/5 ring-2 ring-[#1E9BFF]/25'
                      : 'border-[var(--border)] bg-[var(--card)]'
                  }`}
                >
                  <p className="text-xs text-[var(--muted)]">KSh Kenya Shilling</p>
                  <p className="mt-1 text-base font-extrabold tabular-nums">
                    {formatMoney(kesTotal, 'KES')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">1 USD = KSh {fxRate}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setPayCurrency('USD')}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    payCurrency === 'USD'
                      ? 'border-[#1E9BFF] bg-[#1E9BFF]/5 ring-2 ring-[#1E9BFF]/25'
                      : 'border-[var(--border)] bg-[var(--card)]'
                  }`}
                >
                  <p className="text-xs text-[var(--muted)]">$ US Dollar</p>
                  <p className="mt-1 text-base font-extrabold tabular-nums">
                    {formatMoney(usdTotal, 'USD')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">Card estimate</p>
                </button>
              </div>
            </div>

            {/* Radio List Payment Method matching video */}
            <div>
              <p className="mb-2 text-xs font-semibold text-[var(--muted)]">Payment method</p>
              <div className="space-y-2.5">
                {paymentMethods.map((pm) => {
                  const Icon = pm.icon;
                  const active = method === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setMethod(pm.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                        active
                          ? 'border-[#1E9BFF] bg-[#1E9BFF]/5'
                          : 'border-[var(--border)] bg-[var(--card)] hover:border-[#1E9BFF]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${pm.accent}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                            {pm.title}
                          </p>
                          <p className="text-xs text-[var(--muted)]">{pm.subtitle}</p>
                        </div>
                      </div>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                          active ? 'border-[#1E9BFF]' : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {active && <span className="h-2.5 w-2.5 rounded-full bg-[#1E9BFF]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {method === 'mpesa' ? (
              <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                <div>
                  <label htmlFor="mpesa-phone" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                    M-Pesa Phone Number
                  </label>
                  <input
                    id="mpesa-phone"
                    type="tel"
                    value={mpesaPhone}
                    onChange={(e) => setMpesaPhone(e.target.value)}
                    placeholder="+254781037456"
                    className="font-mono-code min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#16A34A] dark:bg-slate-900"
                  />
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleMpesaPay}
                  className="min-h-[50px] w-full rounded-2xl bg-[#16A34A] text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submitting ? 'Sending STK prompt...' : `Pay ${formatMoney(kesTotal, 'KES')} via M-Pesa`}
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleOtherPay}
                className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
              >
                {method === 'card' && (
                  <div>
                    <label htmlFor="card-num" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      Card Number
                    </label>
                    <input
                      id="card-num"
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="4084 0840 8408 4081"
                      className="font-mono-code min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                    />
                  </div>
                )}

                {method === 'airtel' && (
                  <div>
                    <label htmlFor="airtel-num" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      Airtel Number (+254 73x / 010x)
                    </label>
                    <input
                      id="airtel-num"
                      required
                      value={mpesaPhone}
                      onChange={(e) => setMpesaPhone(e.target.value)}
                      className="font-mono-code min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                    />
                  </div>
                )}

                {method === 'bank' && (
                  <div>
                    <p className="mb-3 text-xs text-[var(--muted)]">
                      Transfer {formatMoney(kesTotal, 'KES')} to AERIQ Kenya Ltd · KCB Meru Branch · Acc 1290448120 · Ref{' '}
                      <span className="font-mono-code font-semibold">{booking.pnr}</span>
                    </p>
                    <label htmlFor="bank-ref" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                      PesaLink Reference Number
                    </label>
                    <input
                      id="bank-ref"
                      required
                      value={bankRef}
                      onChange={(e) => setBankRef(e.target.value)}
                      placeholder="PLK9928172"
                      className="font-mono-code min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm uppercase outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[50px] w-full rounded-2xl bg-[#0B1F3A] text-sm font-semibold text-white transition hover:bg-[#12315C] disabled:opacity-50 dark:bg-[#1E9BFF] dark:text-slate-950"
                >
                  {submitting
                    ? 'Processing payment...'
                    : `Pay ${formatMoney(shownTotal, payCurrency)}`}
                </button>
              </form>
            )}

            <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--muted)]">
              <Lock className="h-3.5 w-3.5" />
              <span>Secured with 256-bit encryption</span>
            </p>
          </div>
        </div>
      </div>

      {/* M-Pesa STK Push Sheet with Processing -> Payment Successful states matching video */}
      {stkSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="M-Pesa STK Push Confirmation"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="w-full max-w-md rounded-t-3xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">
                {stkStatus === 'confirmed'
                  ? 'Payment successful'
                  : stkStatus === 'processing'
                    ? 'Processing payment...'
                    : 'Check Your Phone'}
              </h3>
              <button
                type="button"
                aria-label="Close M-Pesa sheet"
                onClick={() => setStkSheetOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--muted)] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {stkStatus === 'processing' ? (
              <div className="py-8 text-center">
                <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-[#1E9BFF]" />
                <p className="mt-4 text-sm font-semibold">Processing payment...</p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Verifying M-Pesa receipt {formatMoney(kesTotal, 'KES')}
                </p>
              </div>
            ) : stkStatus === 'confirmed' ? (
              <div className="py-8 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-[#16A34A]" />
                <p className="mt-3 text-base font-bold text-[#0B1F3A] dark:text-white">
                  Payment successful
                </p>
                <p className="mt-1 text-xs font-medium text-[var(--muted)]">
                  {formatMoney(kesTotal, 'KES')} paid · Issuing boarding pass...
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-[var(--muted)]">{stkMessage}</p>
                <div className="rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-900">
                  <p className="font-mono-code">CheckoutRequestID: {stkCheckoutId}</p>
                  <p className="mt-1 font-semibold tabular-nums">
                    Amount: {formatMoney(kesTotal, 'KES')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={confirmSandboxMpesa}
                  className="min-h-[48px] w-full rounded-2xl bg-[#16A34A] text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  Confirm Sandbox STK PIN
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Card/Bank Processing Modal matching video */}
      {processingModal !== 'idle' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Payment processing"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[var(--border)] bg-[var(--card)] p-8 text-center shadow-2xl">
            {processingModal === 'processing' ? (
              <>
                <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-[#1E9BFF]" />
                <p className="mt-4 text-base font-bold">Processing payment...</p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {formatMoney(shownTotal, payCurrency)}
                </p>
              </>
            ) : (
              <>
                <CheckCircle2 className="mx-auto h-12 w-12 text-[#16A34A]" />
                <p className="mt-4 text-base font-bold">Payment successful</p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {formatMoney(shownTotal, payCurrency)} paid
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
