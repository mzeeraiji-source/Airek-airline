import { NextRequest, NextResponse } from 'next/server';
import { checkAiRateLimit, parseNaturalFlightSearch } from '@/lib/gemini';
import { recordSearchLog } from '@/lib/store';

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || 'local';
  if (!checkAiRateLimit(ip, 15)) {
    return NextResponse.json(
      { success: false, data: null, error: 'Too many AI search requests. Please wait a minute.', code: 'RATE_LIMITED' },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as { query?: string };
    if (!body.query || body.query.trim().length < 3) {
      return NextResponse.json(
        { success: false, data: null, error: 'Enter a flight request like "Nairobi to Mombasa Friday".', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const parsed = await parseNaturalFlightSearch(body.query);
    recordSearchLog({
      origin: parsed.origin,
      dest: parsed.dest,
      travelDate: parsed.date || '',
      cabin: parsed.cabin || 'economy',
      scope: parsed.scope || 'domestic',
      passengersCount: 1,
      source: 'ai',
      resultsCount: 0,
      queryText: body.query.trim().slice(0, 180),
    });

    return NextResponse.json({ success: true, data: parsed, error: null, code: 'OK' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to parse search';
    if (msg === 'GEMINI_NOT_CONFIGURED') {
      return NextResponse.json(
        {
          success: false,
          data: null,
          error: 'Ask AERIQ natural-language search requires GEMINI_API_KEY in Secrets.',
          code: 'GEMINI_NOT_CONFIGURED',
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { success: false, data: null, error: 'Could not interpret that travel request. Try specifying origin and destination.', code: 'AI_ERROR' },
      { status: 500 }
    );
  }
}
