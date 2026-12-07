import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/?source=twa',
    name: 'AERIQ Kenya — Flights & Boarding',
    short_name: 'AERIQ',
    description:
      'Book domestic and international flights across Kenya and worldwide with M-Pesa STK Push, 3D route maps, and offline boarding passes.',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone'],
    orientation: 'portrait-primary',
    dir: 'ltr',
    lang: 'en-KE',
    background_color: '#0B1F3A',
    theme_color: '#0B1F3A',
    categories: ['travel', 'navigation', 'lifestyle'],
    prefer_related_applications: false,
    icons: [
      {
        src: '/icons/192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Search Flights',
        short_name: 'Search',
        description: 'Find Kenyan & global fares with M-Pesa checkout',
        url: '/',
        icons: [{ src: '/icons/192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'My Boarding Passes',
        short_name: 'Trips',
        description: 'Open upcoming flights and offline QR boarding passes',
        url: '/trips',
        icons: [{ src: '/icons/192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Explore 3D Routes',
        short_name: 'Explore 3D',
        description: 'Browse interactive 3D Kenyan and international corridors',
        url: '/explore',
        icons: [{ src: '/icons/192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
    screenshots: [
      {
        src: '/images/hero-nairobi.jpg',
        sizes: '1280x720',
        type: 'image/jpeg',
        form_factor: 'wide',
        label: 'AERIQ Kenya Desktop & Tablet Booking',
      },
      {
        src: '/images/dest-mombasa.jpg',
        sizes: '720x1280',
        type: 'image/jpeg',
        form_factor: 'narrow',
        label: 'AERIQ Kenya Android & Mobile Experience',
      },
    ],
  };
}
