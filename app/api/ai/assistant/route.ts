import { NextRequest, NextResponse } from 'next/server';
import { askAeriqAssistant, checkAiRateLimit } from '@/lib/gemini';

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || 'local';
  if (!checkAiRateLimit(ip, 20)) {
    return NextResponse.json(
      { success: false, data: null, error: 'Rate limit reached. Try again shortly.', code: 'RATE_LIMITED' },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as { question?: string; lang?: 'en' | 'sw' };
    if (!body.question || body.question.trim().length < 2) {
      return NextResponse.json(
        { success: false, data: null, error: 'Please type a travel question.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const answer = await askAeriqAssistant(body.question, body.lang === 'sw' ? 'sw' : 'en');
    return NextResponse.json({
      success: true,
      data: { answer },
      error: null,
      code: 'OK',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Assistant error';
    if (msg === 'GEMINI_NOT_CONFIGURED') {
      return NextResponse.json(
        {
          success: false,
          data: null,
          error: 'Ask AERIQ assistant requires GEMINI_API_KEY configured in Settings > Secrets.',
          code: 'GEMINI_NOT_CONFIGURED',
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { success: false, data: null, error: 'Ask AERIQ is temporarily unavailable.', code: 'AI_ERROR' },
      { status: 500 }
    );
  }
}
