'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CurrencyCode, LangCode, Profile, SavedPassenger } from '@/lib/types';

interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AeriqContextValue {
  profile: Profile | null;
  savedPassengers: SavedPassenger[];
  loadingAuth: boolean;
  lang: LangCode;
  currency: CurrencyCode;
  theme: 'light' | 'dark';
  isOnline: boolean;
  setLang: (lang: LangCode) => Promise<void>;
  setCurrency: (currency: CurrencyCode) => Promise<void>;
  toggleTheme: () => void;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const AeriqContext = createContext<AeriqContextValue | null>(null);

export function AeriqProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [savedPassengers, setSavedPassengers] = useState<SavedPassenger[]>([]);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [lang, setLangState] = useState<LangCode>('en');
  const [currency, setCurrencyState] = useState<CurrencyCode>('KES');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [isOnline, setIsOnline] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      const json = await res.json();
      if (json.success && json.data) {
        setProfile(json.data.profile);
        setSavedPassengers(json.data.savedPassengers ?? []);
        if (json.data.profile?.lang) setLangState(json.data.profile.lang);
        if (json.data.profile?.currency) setCurrencyState(json.data.profile.currency);
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void refreshSession();

      const savedTheme = localStorage.getItem('aeriq_theme');
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const nextTheme =
        savedTheme === 'dark' || savedTheme === 'light'
          ? savedTheme
          : prefersDark
            ? 'dark'
            : 'light';
      setTheme(nextTheme);
      document.documentElement.classList.toggle('dark', nextTheme === 'dark');

      const savedLang = localStorage.getItem('aeriq_lang');
      if (savedLang === 'en' || savedLang === 'sw') setLangState(savedLang);

      const savedCurr = localStorage.getItem('aeriq_currency');
      if (savedCurr === 'KES' || savedCurr === 'USD') setCurrencyState(savedCurr);

      setIsOnline(navigator.onLine);
    });
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshSession]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem('aeriq_theme', next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  }, []);

  const setLang = useCallback(
    async (next: LangCode) => {
      setLangState(next);
      localStorage.setItem('aeriq_lang', next);
      if (profile) {
        await fetch('/api/auth/session', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lang: next }),
        }).catch(() => undefined);
      }
    },
    [profile]
  );

  const setCurrency = useCallback(
    async (next: CurrencyCode) => {
      setCurrencyState(next);
      localStorage.setItem('aeriq_currency', next);
      if (profile) {
        await fetch('/api/auth/session', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currency: next }),
        }).catch(() => undefined);
      }
    },
    [profile]
  );

  const signOut = useCallback(async () => {
    await fetch('/api/auth/session', { method: 'DELETE' });
    setProfile(null);
    setSavedPassengers([]);
    showToast('Signed out', 'info');
  }, [showToast]);

  return (
    <AeriqContext.Provider
      value={{
        profile,
        savedPassengers,
        loadingAuth,
        lang,
        currency,
        theme,
        isOnline,
        setLang,
        setCurrency,
        toggleTheme,
        refreshSession,
        signOut,
        showToast,
      }}
    >
      {children}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 left-4 z-50 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg md:bottom-4"
        >
          Offline Mode — Showing cached schedules & saved boarding passes
        </div>
      )}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-16 z-50 flex flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto max-w-sm rounded-xl px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              t.tone === 'error'
                ? 'bg-red-600 text-white'
                : t.tone === 'success'
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-[#0B1F3A] text-white dark:bg-slate-800'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AeriqContext.Provider>
  );
}

export function useAeriq() {
  const ctx = useContext(AeriqContext);
  if (!ctx) {
    throw new Error('useAeriq must be used inside AeriqProvider');
  }
  return ctx;
}
