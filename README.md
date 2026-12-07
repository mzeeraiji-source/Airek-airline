# AERIQ Kenya — Flights & Boarding PWA

Flight search, booking, M-Pesa STK Push checkout, interactive 3D route globe & fleet inspector, 3D cabin seat map, Android Play Store TWA packaging, and Admin Analytics Console built on **Next.js 15 App Router** and deployed via **GitHub -> Vercel**.

## Tech Stack
- **Framework**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **3D WebGL**: Three.js (`Route Globe`, `Composite Fleet Inspector`, `3D Cabin Seat Selector`)
- **Validation & Testing**: Zod + Node native test runner (`tsx --test`)
- **Integrations (Free/Sandbox Defaults)**: Gemini AI (`GEMINI_API_KEY`), M-Pesa Daraja Sandbox, Paystack Test Mode, Brevo Email, Open-ER FX

## Local Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Verification Commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Deploying on GitHub -> Vercel

1. Push this repository to GitHub (`main` branch).
2. In Vercel, click **Add New -> Project** and import the GitHub repository (Framework Preset: **Next.js**).
3. Configure Environment Variables in Vercel Project Settings:
   - `GEMINI_API_KEY` — Gemini API key for Ask AERIQ natural-language search & assistant
   - `SESSION_SECRET` — Random 32+ char secret for HTTP-only session cookies
   - `ADMIN_EMAIL` — Defaults to `mzeeraiji@gmail.com`
   - `CRON_SECRET` — Protects the daily `/api/cron` flight generation & FX sync job configured in `vercel.json`
   - `NEXT_PUBLIC_APP_URL` — Custom domain URL (Vercel automatically populates `VERCEL_URL` and `VERCEL_PROJECT_PRODUCTION_URL` as fallback)
   - Optional sandbox keys: `DARAJA_*`, `PAYSTACK_SECRET_KEY`, `BREVO_API_KEY`
4. Deploy. Post-deploy smoke test:

```bash
curl -s https://your-vercel-domain.vercel.app/api/health
```

Expected JSON: `{ "success": true, "data": { "status": "ok", ... } }`.

## Android Play Store TWA Setup

1. Replace the SHA-256 certificate fingerprint in `public/.well-known/assetlinks.json` with your Google Play App Signing fingerprint.
2. Package via Bubblewrap using `ke.aeriq.app` and `https://your-vercel-domain.vercel.app/manifest.webmanifest`.
