'use client';

import React from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { useAeriq } from '@/components/providers/AeriqProvider';
import { getCopy } from '@/lib/i18n';

interface BookingStepperProps {
  bookingId: string;
  currentStep: 1 | 2 | 3;
}

export function BookingStepper({ bookingId, currentStep }: BookingStepperProps) {
  const { lang } = useAeriq();
  const t = getCopy(lang);

  const steps = [
    { num: 1, label: t.stepPassengers, href: `/book/${bookingId}/passengers` },
    { num: 2, label: t.stepSeats, href: `/book/${bookingId}/seats` },
    { num: 3, label: t.stepPayment, href: `/book/${bookingId}/payment` },
  ];

  return (
    <nav aria-label="Booking progress" className="mb-6">
      <ol className="flex items-center justify-between gap-2">
        {steps.map((step, idx) => {
          const isDone = step.num < currentStep;
          const isCurrent = step.num === currentStep;
          const node = (
            <div className="flex items-center gap-2">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition ${
                  isDone
                    ? 'bg-[#16A34A] text-white'
                    : isCurrent
                      ? 'bg-[#0B1F3A] text-white dark:bg-[#1E9BFF] dark:text-slate-950'
                      : 'border border-[var(--border)] bg-[var(--card)] text-[var(--muted)]'
                }`}
              >
                {isDone ? <Check className="h-3.5 w-3.5" /> : step.num}
              </span>
              <span
                className={`text-xs font-semibold whitespace-nowrap ${
                  isCurrent
                    ? 'text-[#0B1F3A] dark:text-white'
                    : isDone
                      ? 'text-[#16A34A]'
                      : 'text-[var(--muted)]'
                }`}
              >
                {step.label}
              </span>
            </div>
          );

          return (
            <React.Fragment key={step.num}>
              <li className="shrink-0">
                {isDone ? (
                  <Link href={step.href} className="inline-flex min-h-[36px] items-center">
                    {node}
                  </Link>
                ) : (
                  <div className="inline-flex min-h-[36px] items-center">{node}</div>
                )}
              </li>
              {idx < steps.length - 1 && (
                <li aria-hidden="true" className="h-px flex-1 bg-[var(--border)]" />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
