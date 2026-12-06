'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, Home, PlaneTakeoff, ShieldCheck, Sparkles, User } from 'lucide-react';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { getCopy } from '@/lib/i18n';
import { AskAeriqDrawer } from '@/components/assistant/AskAeriqDrawer';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile, lang } = useAeriq();
  const t = getCopy(lang);
  const [aiOpen, setAiOpen] = useState(false);

  const navItems = [
    { href: '/', label: t.navBook, icon: Home, match: (p: string) => p === '/' || p.startsWith('/search') || p.startsWith('/flight') || p.startsWith('/book') },
    { href: '/trips', label: t.navTrips, icon: PlaneTakeoff, match: (p: string) => p.startsWith('/trips') },
    { href: '/explore', label: t.navExplore, icon: Compass, match: (p: string) => p.startsWith('/explore') },
    { href: '/profile', label: t.navProfile, icon: User, match: (p: string) => p.startsWith('/profile') },
  ];

  const hasCustomMobileHeader =
    pathname === '/' ||
    pathname.startsWith('/search') ||
    pathname.startsWith('/flight') ||
    pathname.startsWith('/book');

  const isCheckoutFlow =
    pathname.startsWith('/flight') ||
    (pathname.startsWith('/book') && !pathname.includes('/confirmed'));

  return (
    <div className={`min-h-screen bg-[var(--bg)] text-[var(--text)] ${isCheckoutFlow ? 'pb-24 md:pb-12' : 'pb-20 md:pb-8'}`}>
      {/* Desktop Top Navigation (and mobile top bar only on secondary tabs without custom hero headers) */}
      <header
        className={`${
          hasCustomMobileHeader ? 'hidden md:block' : 'block'
        } sticky top-0 z-30 h-14 border-b border-[var(--border)] bg-[var(--card)]/90 backdrop-blur-md md:h-16`}
      >
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single wordmark */}
          <Link
            href="/"
            className="font-display text-lg font-bold tracking-tight text-[#0B1F3A] dark:text-white whitespace-nowrap shrink-0"
          >
            AERIQ
          </Link>

          {/* Zone 2: 4-5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            {navItems.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 hover:text-[#0B1F3A] dark:hover:text-white ${
                    active
                      ? 'border-b-2 border-[#1E9BFF] text-[#0B1F3A] dark:text-white font-semibold'
                      : ''
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            {profile?.role === 'admin' && (
              <Link
                href="/admin"
                className={`py-1 transition-colors whitespace-nowrap shrink-0 hover:text-[#0B1F3A] dark:hover:text-white ${
                  pathname.startsWith('/admin')
                    ? 'border-b-2 border-[#F5B301] text-[#0B1F3A] dark:text-white font-semibold'
                    : ''
                }`}
              >
                {t.navAdmin}
              </Link>
            )}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {profile ? (
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#12315C] dark:bg-[#1E9BFF] dark:text-slate-950 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#F5B301] dark:text-slate-950" />
                <span>{t.askAeriq}</span>
              </button>
            ) : (
              <Link
                href="/sign-in"
                className="inline-flex min-h-[40px] items-center rounded-xl bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#12315C] dark:bg-[#1E9BFF] dark:text-slate-950 whitespace-nowrap shrink-0"
              >
                {t.signIn}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main>{children}</main>

      {/* Mobile Fixed Bottom Tab Bar (hidden during focused checkout flow) */}
      {!isCheckoutFlow && (
        <nav
          aria-label="Mobile bottom navigation"
          className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-4 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md md:hidden"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-[#1E9BFF] font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[11px] tracking-tight whitespace-nowrap">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}

      {/* Admin quick access pill on mobile only when signed in as admin */}
      {profile?.role === 'admin' && !pathname.startsWith('/admin') && (
        <Link
          href="/admin"
          className="fixed bottom-20 right-4 z-30 flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-3 py-2 text-xs font-semibold text-white shadow-lg md:hidden dark:bg-[#F5B301] dark:text-slate-950"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>{t.navAdmin}</span>
        </Link>
      )}

      <AskAeriqDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}
