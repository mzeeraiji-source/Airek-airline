'use client';

import React from 'react';

interface AirlineLogoProps {
  code: string;
  name?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
}

const AIRLINE_COLORS: Record<string, string> = {
  KQ: '#C8102E',
  JM: '#E11D48',
  F2: '#B45309',
  P2: '#047857',
  QW: '#0284C7',
  WB: '#0369A1',
  ET: '#15803D',
  EK: '#B91C1C',
  QR: '#6D1D45',
  BA: '#1E3A8A',
  TK: '#DC2626',
  KL: '#00A1DE',
};

export function AirlineLogo({ code, name, color, size = 'md' }: AirlineLogoProps) {
  const bg = color || AIRLINE_COLORS[code] || '#12315C';
  const dims =
    size === 'sm' ? 'h-8 w-8 text-[11px]' : size === 'lg' ? 'h-12 w-12 text-sm' : 'h-10 w-10 text-xs';

  return (
    <div
      className={`${dims} relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl font-bold text-white shadow-sm`}
      style={{ backgroundColor: bg }}
      aria-label={name || code}
      title={name || code}
    >
      <svg
        viewBox="0 0 40 40"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        aria-hidden="true"
      >
        <path d="M24 0L40 0L40 40L8 40Z" fill="#FFFFFF" />
      </svg>
      <span className="font-mono-code relative z-10 tracking-tight">{code}</span>
    </div>
  );
}
