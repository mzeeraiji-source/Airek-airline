'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, Lock, Mail, Navigation, ShieldCheck } from 'lucide-react';
import { useAeriq } from '@/components/providers/AeriqProvider';

function SignInContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get('next') || '/';
  const { refreshSession, showToast } = useAeriq();

  const [tab, setTab] = useState<'password' | 'register' | 'magic'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: tab,
          email,
          password: tab === 'magic' ? undefined : password,
          fullName: tab === 'register' ? fullName : undefined,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(json.error || 'Authentication failed');
        return;
      }
      await refreshSession();
      showToast(
        tab === 'magic'
          ? 'Magic link verified. Welcome to AERIQ!'
          : `Welcome back, ${json.data.profile.fullName}`,
        'success'
      );
      router.push(nextUrl);
    } catch {
      setErrorMsg('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (mode: 'demo_user' | 'demo_admin' | 'google') => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(json.error || 'Unable to sign in');
        return;
      }
      await refreshSession();
      showToast(`Welcome back, ${json.data.profile.fullName}`, 'success');
      router.push(nextUrl);
    } catch {
      setErrorMsg('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1F3A] lg:grid lg:grid-cols-12">
      {/* Hero Top (mobile) / Left (desktop) */}
      <div className="relative flex min-h-[250px] flex-col justify-between overflow-hidden p-6 text-white lg:col-span-6 lg:min-h-screen lg:p-10">
        <img
          src="/images/hero-nairobi.jpg"
          alt="AERIQ Kenya Nairobi skyline departure"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A] via-[#0B1F3A]/45 to-[#0B1F3A]/30" />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1F3A]/90 shadow-md ring-1 ring-white/25">
              <Navigation className="h-4 w-4 fill-white text-white" />
            </span>
            <span className="font-display text-lg font-extrabold tracking-[0.14em] text-white">
              AERIQ
            </span>
          </div>
          <Link
            href="/?autostart=1"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-black/25 px-3 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>

        <div className="relative z-10 mt-10 hidden max-w-md lg:block">
          <h1 className="font-display text-4xl font-bold leading-tight [text-wrap:balance]">
            Fly seamlessly across Kenya and worldwide.
          </h1>
          <p className="mt-3 text-sm text-sky-100/90">
            Book flights across Kenya and over 90 countries worldwide with instant M-Pesa STK Push and offline boarding passes.
          </p>
        </div>
      </div>

      {/* Overlapping White Sign-In Sheet matching video */}
      <div className="relative z-20 -mt-7 flex min-h-[calc(100vh-220px)] items-start justify-center rounded-t-[28px] bg-[var(--card)] px-6 pb-10 pt-7 text-[var(--text)] shadow-2xl lg:col-span-6 lg:mt-0 lg:min-h-screen lg:items-center lg:rounded-none lg:p-12">
        <div className="w-full max-w-md">
          <h2 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white sm:text-3xl">
            Welcome back
          </h2>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            Sign in to book flights across Kenya and to over 90 countries worldwide.
          </p>

          <div className="mt-5 grid grid-cols-3 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {[
              { id: 'password', label: 'Password' },
              { id: 'magic', label: 'Magic link' },
              { id: 'register', label: 'Create account' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id as 'password' | 'register' | 'magic');
                  setErrorMsg('');
                }}
                className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-white text-[#0B1F3A] shadow-sm dark:bg-[#0B1F3A] dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {tab === 'register' && (
              <div>
                <label htmlFor="auth-name" className="mb-1.5 block text-xs font-medium text-[var(--text)]">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Amina Wanjiku"
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-[var(--text)]">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--muted)]" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="amina@aeriq.ke"
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-slate-50 pl-10 pr-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                />
              </div>
            </div>

            {tab !== 'magic' && (
              <div>
                <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-[var(--text)]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--muted)]" />
                  <input
                    id="auth-password"
                    type={showPw ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-slate-50 pl-10 pr-12 text-sm outline-none focus:border-[#1E9BFF] dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-1 top-1 flex min-h-[44px] min-w-[44px] items-center justify-center text-slate-500"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {tab === 'password' && (
                  <div className="mt-1.5 text-right">
                    <button
                      type="button"
                      onClick={() => setTab('magic')}
                      className="text-xs font-semibold text-[#1E9BFF] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[50px] w-full rounded-2xl bg-[#0B1F3A] text-sm font-semibold text-white shadow-sm transition hover:bg-[#12315C] disabled:opacity-50 dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              {submitting
                ? 'Signing in...'
                : tab === 'magic'
                  ? 'Send & Verify Magic Link'
                  : tab === 'register'
                    ? 'Create Account'
                    : 'Sign In'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border)]" />
            <span className="text-xs text-[var(--muted)]">or continue with</span>
            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => quickLogin('google')}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-semibold transition hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-[#0B1F3A] dark:bg-slate-800 dark:text-white">
                G
              </span>
              <span>Google · Demo Traveler</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => quickLogin('demo_admin')}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-semibold transition hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ShieldCheck className="h-4 w-4 text-[#F5B301]" />
              <span>Demo Admin</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0B1F3A]" />}>
      <SignInContent />
    </Suspense>
  );
}
