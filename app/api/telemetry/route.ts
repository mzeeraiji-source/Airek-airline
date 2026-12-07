/**
 * Data collection endpoint for traveler feedback, route requests, and PWA/TWA install events.
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionProfile } from '@/lib/auth';
import { recordAuditEvent, recordFeedbackLog } from '@/lib/store';
import { normalizeKenyanPhone } from '@/lib/validators';

const FeedbackSchema = z.object({
  type: z.literal('feedback'),
  topic: z.enum(['booking', 'mpesa', 'app_experience', 'route_request']),
  rating: z.number().int().min(1).max(5),
  message: z.string().trim().min(4).max(500),
  phone: z.string().optional(),
  platform: z.enum(['web', 'android_twa', 'ios_pwa']).default('web'),
});

const EventSchema = z.object({
  type: z.literal('event'),
  category: z.enum(['pwa', 'search', 'booking']),
  action: z.string().trim().min(2).max(60),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const profile = await getSessionProfile();
    const raw = await req.json();

    if (raw?.type === 'feedback') {
      const parsed = FeedbackSchema.safeParse(raw);
      if (!parsed.success) {
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: parsed.error.issues[0]?.message || 'Invalid feedback payload',
            code: 'VALIDATION_ERROR',
          },
          { status: 400 }
        );
      }

      const normalizedPhone = parsed.data.phone
        ? normalizeKenyanPhone(parsed.data.phone) ?? undefined
        : profile?.phone;

      const entry = recordFeedbackLog({
        userEmail: profile?.email || 'guest@aeriq.ke',
        phone: normalizedPhone,
        topic: parsed.data.topic,
        rating: parsed.data.rating,
        message: parsed.data.message,
        platform: parsed.data.platform,
      });

      return NextResponse.json(
        { success: true, data: { feedback: entry }, error: null, code: 'CREATED' },
        { status: 201 }
      );
    }

    const parsedEvent = EventSchema.safeParse(raw);
    if (!parsedEvent.success) {
      return NextResponse.json(
        { success: false, data: null, error: 'Unsupported telemetry payload', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const ev = recordAuditEvent({
      category: parsedEvent.data.category,
      action: parsedEvent.data.action,
      actorEmail: profile?.email,
      metadata: parsedEvent.data.metadata,
    });

    return NextResponse.json({ success: true, data: { event: ev }, error: null, code: 'CREATED' }, { status: 201 });
  } catch {
    return NextResponse.json(
      { success: false, data: null, error: 'Unable to record data event.', code: 'SERVER_ERROR' },
      { status: 500 }
    );
  }
}
