/**
 * Server/shared environment & URL resolution helpers for GitHub -> Vercel + Next.js deployments.
 * Never exposes secret values to client components.
 */

export interface DeploymentStatus {
  platform: 'vercel' | 'node';
  environment: 'production' | 'preview' | 'development';
  storageMode: 'vercel_tmp' | 'local_fs';
  appUrl: string;
  region: string | null;
  gitRef: string | null;
  gitCommitSha: string | null;
  integrations: {
    geminiConfigured: boolean;
    darajaConfigured: boolean;
    paystackConfigured: boolean;
    brevoConfigured: boolean;
    supabaseConfigured: boolean;
    cronProtected: boolean;
    sessionSecretConfigured: boolean;
  };
}

function normalizeUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === 'MY_APP_URL') return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

/**
 * Resolves the canonical public origin across Vercel preview/production,
 * custom domains, AI Studio runtime, and localhost development.
 */
export function getAppBaseUrl(requestOrigin?: string): string {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
    requestOrigin,
  ];
  for (const c of candidates) {
    const normalized = normalizeUrl(c);
    if (normalized) return normalized;
  }
  return 'http://localhost:3000';
}

export function isVercelRuntime(): boolean {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

export function getDeploymentStatus(requestOrigin?: string): DeploymentStatus {
  const onVercel = isVercelRuntime();
  const vercelEnv = process.env.VERCEL_ENV;
  const environment: DeploymentStatus['environment'] =
    vercelEnv === 'production' || (process.env.NODE_ENV === 'production' && !vercelEnv)
      ? 'production'
      : vercelEnv === 'preview'
        ? 'preview'
        : 'development';

  return {
    platform: onVercel ? 'vercel' : 'node',
    environment,
    storageMode: onVercel ? 'vercel_tmp' : 'local_fs',
    appUrl: getAppBaseUrl(requestOrigin),
    region: process.env.VERCEL_REGION || null,
    gitRef: process.env.VERCEL_GIT_COMMIT_REF || null,
    gitCommitSha: process.env.VERCEL_GIT_COMMIT_SHA
      ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
      : null,
    integrations: {
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      darajaConfigured: Boolean(
        process.env.DARAJA_CONSUMER_KEY && process.env.DARAJA_CONSUMER_SECRET
      ),
      paystackConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY),
      brevoConfigured: Boolean(process.env.BREVO_API_KEY),
      supabaseConfigured: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ),
      cronProtected: Boolean(process.env.CRON_SECRET),
      sessionSecretConfigured: Boolean(process.env.SESSION_SECRET),
    },
  };
}
