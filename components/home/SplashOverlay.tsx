'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Navigation, Sparkles } from 'lucide-react';
import { useSearchParams } from 'next/navigation';

export function SplashOverlay() {
  const searchParams = useSearchParams();
  const autostart = searchParams.get('autostart') === '1';
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (autostart) return;
    if (sessionStorage.getItem('aeriq_splash_seen') === '1') return;

    const showTimer = setTimeout(() => setVisible(true), 0);
    const hideTimer = setTimeout(() => {
      sessionStorage.setItem('aeriq_splash_seen', '1');
      setVisible(false);
    }, 1550);
    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, [autostart]);

  const dismiss = () => {
    sessionStorage.setItem('aeriq_splash_seen', '1');
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          onClick={dismiss}
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[radial-gradient(circle_at_50%_42%,#15386B_0%,#0B1F3A_48%,#071529_100%)] px-6 py-12 text-white"
        >
          <div />

          <div className="flex flex-col items-center text-center">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-[#3B82F6]/35 bg-[#12315C]/70 shadow-[0_0_50px_rgba(30,155,255,0.28)]"
            >
              <Navigation className="h-10 w-10 fill-white text-white" />
              <Sparkles className="absolute right-3 top-3 h-3.5 w-3.5 text-[#F5B301]" />
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.35 }}
              className="font-display mt-7 text-4xl font-extrabold tracking-[0.26em] text-white sm:text-5xl"
            >
              AERIQ
            </motion.h1>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.35 }}
              className="mt-2.5 text-sm font-medium tracking-wide text-slate-300"
            >
              Fly Smarter. Anywhere.
            </motion.p>
          </div>

          <div className="flex flex-col items-center gap-4">
            <div className="h-1 w-10 overflow-hidden rounded-full bg-white/15">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '100%' }}
                transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                className="h-full w-1/2 rounded-full bg-[#F5B301]"
              />
            </div>
            <button
              type="button"
              onClick={dismiss}
              className="min-h-[40px] rounded-xl px-4 text-xs font-medium text-white/60 transition hover:text-white"
            >
              Skip
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
