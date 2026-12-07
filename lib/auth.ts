/**
 * Cookie-based session authentication and role-based access helpers.
 */

import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { getDb, hashPassword, persistDb, verifyPassword } from './store';
import type { Profile } from './types';

const COOKIE_NAME = 'aeriq_session';
const SECRET = process.env.SESSION_SECRET || 'aeriq-kenya-session-signing-key-2026';

function signPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', SECRET).update(payloadB64).digest('base64url');
}

export function createSessionToken(userId: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 14; // 14 days
  const payloadB64 = Buffer.from(JSON.stringify({ userId, exp }), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string): { userId: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      userId: string;
      exp: number;
    };
    if (!parsed.userId || parsed.exp < Date.now()) return null;
    return { userId: parsed.userId };
  } catch {
    return null;
  }
}

export async function getSessionProfile(): Promise<Profile | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const verified = verifySessionToken(token);
  if (!verified) return null;
  const db = getDb();
  return db.profiles.find((p) => p.id === verified.userId) ?? null;
}

export async function setSessionCookie(userId: string): Promise<void> {
  const cookieStore = await cookies();
  const hdrs = await headers();
  const isHttps =
    hdrs.get('x-forwarded-proto') === 'https' ||
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.APP_URL?.startsWith('https://'));
  const token = createSessionToken(userId);
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export function authenticateEmailPassword(email: string, password: string): Profile | null {
  const db = getDb();
  const lower = email.trim().toLowerCase();
  const profile = db.profiles.find((p) => p.email.toLowerCase() === lower);
  const hash = db.passwordHashes[lower];
  if (!profile || !hash) return null;
  if (!verifyPassword(password, hash)) return null;
  return profile;
}

export function registerOrSignInEmail(params: {
  email: string;
  fullName?: string;
  password?: string;
  phone?: string;
}): Profile {
  const db = getDb();
  const lower = params.email.trim().toLowerCase();
  let profile = db.profiles.find((p) => p.email.toLowerCase() === lower);
  if (!profile) {
    const isAdmin = lower === (process.env.ADMIN_EMAIL || 'mzeeraiji@gmail.com').toLowerCase();
    profile = {
      id: `user-${crypto.randomUUID().slice(0, 8)}`,
      fullName: params.fullName?.trim() || lower.split('@')[0],
      email: lower,
      phone: params.phone || '254781037456',
      role: isAdmin ? 'admin' : 'user',
      lang: 'en',
      currency: 'KES',
      createdAt: new Date().toISOString(),
    };
    db.profiles.push(profile);
    if (params.password) {
      db.passwordHashes[lower] = hashPassword(params.password);
    }
    persistDb(db);
  }
  return profile;
}
