'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { LogOut, MessageCircle, Moon, ShieldCheck, Sun, Trash2, User } from 'lucide-react';
import { AppShell } from '@/components/shared/AppShell';
import { PWAInstallButton } from '@/components/shared/PWAInstallButton';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { getCopy } from '@/lib/i18n';

export default function ProfilePage() {
  const {
    profile,
    savedPassengers,
    lang,
    currency,
    theme,
    setLang,
    setCurrency,
    toggleTheme,
    refreshSession,
    signOut,
    showToast,
  } = useAeriq();
  const t = getCopy(lang);

  const [draftFullName, setDraftFullName] = useState<string | null>(null);
  const [draftPhone, setDraftPhone] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fullName = draftFullName ?? profile?.fullName ?? '';
  const phone =
    draftPhone ??
    (profile ? (profile.phone.startsWith('254') ? `+${profile.phone}` : profile.phone) : '');
  const setFullName = setDraftFullName;
  const setPhone = setDraftPhone;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/auth/session', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, phone }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast(json.error || 'Could not update profile', 'error');
        return;
      }
      setDraftFullName(null);
      setDraftPhone(null);
      await refreshSession();
      showToast('Profile saved', 'success');
    } finally {
      setSaving(false);
    }
  };

  const deleteSavedPassenger = async (id: string) => {
    await fetch('/api/auth/session', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deleteSavedPassengerId: id }),
    });
    await refreshSession();
    showToast('Saved passenger removed', 'info');
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
        <h1 className="font-display text-2xl font-bold">{t.navProfile}</h1>

        {/* Account Section */}
        {profile ? (
          <form
            onSubmit={handleSave}
            className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B1F3A] text-white dark:bg-[#1E9BFF] dark:text-slate-950">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold">{profile.fullName}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {profile.email} · <span className="capitalize">{profile.role}</span>
                  </p>
                </div>
              </div>
              {profile.role === 'admin' && (
                <Link
                  href="/admin"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F5B301] px-3.5 text-xs font-semibold text-[#0B1F3A]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Admin Console</span>
                </Link>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                  Full name
                </label>
                <input
                  id="prof-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3 text-sm dark:bg-slate-900"
                />
              </div>
              <div>
                <label htmlFor="prof-phone" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                  M-Pesa Phone (+254)
                </label>
                <input
                  id="prof-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="font-mono-code min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3 text-sm dark:bg-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-[#0B1F3A] px-5 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              {saving ? 'Saving...' : 'Save profile'}
            </button>
          </form>
        ) : (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6">
            <p className="text-sm font-medium">
              Sign in to sync your saved travelers, M-Pesa phone number, and boarding passes.
            </p>
            <Link
              href="/sign-in?next=/profile"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#0B1F3A] px-5 text-xs font-semibold text-white dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              {t.signIn}
            </Link>
          </div>
        )}

        {/* Preferences: Language, Currency, Dark Mode */}
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <h2 className="text-base font-bold">Preferences</h2>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium">{t.language}</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold ${
                  lang === 'en' ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white' : ''
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLang('sw')}
                className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold ${
                  lang === 'sw' ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white' : ''
                }`}
              >
                Kiswahili
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <span className="text-sm font-medium">{t.currency}</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCurrency('KES')}
                className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold ${
                  currency === 'KES' ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white' : ''
                }`}
              >
                KES (KSh)
              </button>
              <button
                type="button"
                onClick={() => setCurrency('USD')}
                className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold ${
                  currency === 'USD' ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white' : ''
                }`}
              >
                USD ($)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <span className="text-sm font-medium">Appearance</span>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border)] px-4 text-xs font-semibold"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[#F5B301]" /> : <Moon className="h-4 w-4" />}
              <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
            </button>
          </div>
        </section>

        {/* Saved Passengers */}
        {profile && (
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <h2 className="text-base font-bold">Saved Travelers</h2>
            {savedPassengers.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--muted)]">
                No saved travelers yet. Check “Save traveler details” during checkout.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {savedPassengers.map((sp) => (
                  <div
                    key={sp.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border)] px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">
                        {sp.title} {sp.firstName} {sp.lastName}
                      </p>
                      <p className="font-mono-code text-xs text-[var(--muted)]">
                        {sp.nationality} · {sp.docType.toUpperCase()} {sp.docNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove saved traveler ${sp.firstName}`}
                      onClick={() => deleteSavedPassenger(sp.id)}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* PWA Install & Support */}
        <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <PWAInstallButton />

          <a
            href="https://wa.me/254781037456?text=Hello%20AERIQ%20Kenya%20Support"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{t.whatsappSupport}: 0781 037 456</span>
          </a>

          {profile && (
            <button
              type="button"
              onClick={signOut}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <LogOut className="h-4 w-4" />
              <span>{t.signOut}</span>
            </button>
          )}
        </section>
      </div>
    </AppShell>
  );
}
