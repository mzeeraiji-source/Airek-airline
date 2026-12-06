import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateEmailPassword,
  clearSessionCookie,
  getSessionProfile,
  registerOrSignInEmail,
  setSessionCookie,
} from '@/lib/auth';
import { getDb, persistDb } from '@/lib/store';
import { normalizeKenyanPhone } from '@/lib/validators';

export async function GET() {
  const profile = await getSessionProfile();
  const db = getDb();
  const savedPassengers = profile
    ? db.savedPassengers.filter((sp) => sp.userId === profile.id)
    : [];

  return NextResponse.json({
    success: true,
    data: { profile, savedPassengers },
    error: null,
    code: 'OK',
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      mode: 'password' | 'register' | 'magic' | 'google' | 'demo_admin' | 'demo_user';
      email?: string;
      password?: string;
      fullName?: string;
      phone?: string;
    };

    if (body.mode === 'demo_admin') {
      const admin = registerOrSignInEmail({
        email: 'mzeeraiji@gmail.com',
        fullName: 'Brian Mwenda',
        phone: '254781037456',
      });
      await setSessionCookie(admin.id);
      return NextResponse.json({ success: true, data: { profile: admin }, error: null, code: 'OK' });
    }

    if (body.mode === 'demo_user' || body.mode === 'google') {
      const targetEmail = body.email?.trim() || 'amina@aeriq.ke';
      const user = registerOrSignInEmail({
        email: targetEmail,
        fullName: body.fullName || (targetEmail === 'amina@aeriq.ke' ? 'Amina Wanjiku' : undefined),
      });
      await setSessionCookie(user.id);
      return NextResponse.json({ success: true, data: { profile: user }, error: null, code: 'OK' });
    }

    if (!body.email || !body.email.includes('@')) {
      return NextResponse.json(
        { success: false, data: null, error: 'Please enter a valid email address.', code: 'INVALID_EMAIL' },
        { status: 400 }
      );
    }

    if (body.mode === 'magic') {
      const user = registerOrSignInEmail({
        email: body.email,
        fullName: body.fullName,
      });
      const db = getDb();
      db.emailLogs.unshift({
        id: `em-${Date.now()}`,
        toEmail: user.email,
        subject: 'Your AERIQ Kenya sign-in magic link',
        status: 'sent',
        sentAt: new Date().toISOString(),
      });
      persistDb(db);
      await setSessionCookie(user.id);
      return NextResponse.json({ success: true, data: { profile: user, magicVerified: true }, error: null, code: 'OK' });
    }

    if (body.mode === 'register') {
      if (!body.password || body.password.length < 6) {
        return NextResponse.json(
          { success: false, data: null, error: 'Password must be at least 6 characters.', code: 'WEAK_PASSWORD' },
          { status: 400 }
        );
      }
      const user = registerOrSignInEmail({
        email: body.email,
        fullName: body.fullName,
        password: body.password,
        phone: body.phone,
      });
      await setSessionCookie(user.id);
      return NextResponse.json({ success: true, data: { profile: user }, error: null, code: 'CREATED' });
    }

    // password login
    if (!body.password) {
      return NextResponse.json(
        { success: false, data: null, error: 'Password is required.', code: 'MISSING_PASSWORD' },
        { status: 400 }
      );
    }
    const authed = authenticateEmailPassword(body.email, body.password);
    if (!authed) {
      return NextResponse.json(
        { success: false, data: null, error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' },
        { status: 401 }
      );
    }
    await setSessionCookie(authed.id);
    return NextResponse.json({ success: true, data: { profile: authed }, error: null, code: 'OK' });
  } catch {
    return NextResponse.json(
      { success: false, data: null, error: 'Unable to authenticate right now.', code: 'AUTH_ERROR' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionProfile();
  if (!session) {
    return NextResponse.json(
      { success: false, data: null, error: 'Sign in required.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }
  const body = (await req.json()) as {
    fullName?: string;
    phone?: string;
    lang?: 'en' | 'sw';
    currency?: 'KES' | 'USD';
    deleteSavedPassengerId?: string;
  };
  const db = getDb();
  const profile = db.profiles.find((p) => p.id === session.id);
  if (!profile) {
    return NextResponse.json(
      { success: false, data: null, error: 'Profile not found.', code: 'NOT_FOUND' },
      { status: 404 }
    );
  }
  if (body.fullName && body.fullName.trim().length >= 2) {
    profile.fullName = body.fullName.trim();
  }
  if (body.phone) {
    const norm = normalizeKenyanPhone(body.phone);
    if (!norm) {
      return NextResponse.json(
        { success: false, data: null, error: 'Use a valid Kenyan phone (+254 / 07xx / 01xx).', code: 'INVALID_PHONE' },
        { status: 400 }
      );
    }
    profile.phone = norm;
  }
  if (body.lang === 'en' || body.lang === 'sw') {
    profile.lang = body.lang;
  }
  if (body.currency === 'KES' || body.currency === 'USD') {
    profile.currency = body.currency;
  }
  if (body.deleteSavedPassengerId) {
    db.savedPassengers = db.savedPassengers.filter(
      (sp) => !(sp.id === body.deleteSavedPassengerId && sp.userId === profile.id)
    );
  }
  persistDb(db);
  return NextResponse.json({
    success: true,
    data: {
      profile,
      savedPassengers: db.savedPassengers.filter((sp) => sp.userId === profile.id),
    },
    error: null,
    code: 'OK',
  });
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ success: true, data: null, error: null, code: 'SIGNED_OUT' });
}
