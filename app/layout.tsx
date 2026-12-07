import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { AeriqProvider } from '@/components/providers/AeriqProvider';
import { getAppBaseUrl } from '@/lib/env';

const displayFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
});

const bodyFont = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-body',
});

const monoFont = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const viewport: Viewport = {
  themeColor: '#0B1F3A',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(getAppBaseUrl()),
  title: 'AERIQ Kenya — Flights Across Kenya & Worldwide',
  description:
    'Book domestic and international flights across Kenya and over 90 countries with M-Pesa STK Push, live seat maps, and instant boarding passes.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'AERIQ',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'AERIQ Kenya — Flights Across Kenya & Worldwide',
    description:
      'Book domestic and international flights across Kenya and over 90 countries with M-Pesa STK Push, live seat maps, and instant boarding passes.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AERIQ Kenya — Flights Across Kenya & Worldwide',
    description:
      'Book domestic and international flights across Kenya and over 90 countries with M-Pesa STK Push, live seat maps, and instant boarding passes.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[var(--bg)] text-[var(--text)] antialiased" suppressHydrationWarning>
        <AeriqProvider>{children}</AeriqProvider>
      </body>
    </html>
  );
}
