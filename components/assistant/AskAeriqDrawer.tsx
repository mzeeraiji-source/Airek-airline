'use client';

import React, { useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { getCopy } from '@/lib/i18n';

interface AskAeriqDrawerProps {
  open: boolean;
  onClose: () => void;
}

const SAMPLE_PROMPTS = [
  'Cheapest flight from Nairobi to Mombasa?',
  'Which airport is closest to Meru?',
  'Do Kenyans need a visa for Kigali or London?',
  'Can I pay with M-Pesa?',
];

export function AskAeriqDrawer({ open, onClose }: AskAeriqDrawerProps) {
  const { lang } = useAeriq();
  const t = getCopy(lang);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([
    {
      role: 'assistant',
      text:
        lang === 'sw'
          ? 'Karibu AERIQ! Uliza kuhusu ratiba za ndege, nauli, viwanja vya karibu na Meru, au mahitaji ya visa.'
          : 'Hello! Ask me about Kenyan domestic & international routes, Meru connections, visa rules, or M-Pesa checkout.',
    },
  ]);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setLoading(true);
    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, lang }),
      });
      const json = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: json.success
            ? json.data.answer
            : json.error || 'Unable to reach Ask AERIQ right now.',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Network error reaching Ask AERIQ.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.askAeriq}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm md:items-center md:p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0E223D] md:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#F5B301] dark:bg-[#1E9BFF] dark:text-slate-950">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold">{t.askAeriq}</h2>
              <p className="text-xs text-[var(--muted)]">Grounded in live AERIQ Kenya routes</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Ask AERIQ"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#0B1F3A] text-white dark:bg-[#1E9BFF] dark:text-slate-950'
                    : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs text-[var(--muted)]">Checking AERIQ routes...</div>
          )}
        </div>

        <div className="border-t border-slate-200 px-4 pb-4 pt-3 dark:border-slate-700">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {SAMPLE_PROMPTS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => submitQuestion(sp)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {sp}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion(question);
            }}
            className="flex items-center gap-2"
          >
            <label htmlFor="ask-aeriq-input" className="sr-only">
              Ask a travel question
            </label>
            <input
              id="ask-aeriq-input"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about routes, baggage, Meru airports, visas..."
              className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-[#1E9BFF] dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              aria-label="Send question"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#0B1F3A] text-white transition hover:bg-[#12315C] disabled:opacity-50 dark:bg-[#1E9BFF] dark:text-slate-950"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
