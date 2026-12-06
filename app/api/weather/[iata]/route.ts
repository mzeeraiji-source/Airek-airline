import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/store';

function weatherLabel(code: number): string {
  if (code === 0) return 'Clear skies';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Morning mist';
  if (code <= 67) return 'Light showers';
  if (code <= 82) return 'Tropical rain';
  return 'Thunderstorms';
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ iata: string }> }
) {
  const { iata } = await context.params;
  const db = getDb();
  const airport = db.airports.find((a) => a.iata === iata.toUpperCase());
  if (!airport) {
    return NextResponse.json(
      { success: false, data: null, error: 'Airport not found', code: 'NOT_FOUND' },
      { status: 404 }
    );
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${airport.lat}&longitude=${airport.lng}&current=temperature_2m,weather_code,wind_speed_10m`,
      { signal: controller.signal }
    );
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number };
      };
      if (json.current) {
        return NextResponse.json({
          success: true,
          data: {
            tempC: Math.round(json.current.temperature_2m ?? 24),
            condition: weatherLabel(json.current.weather_code ?? 1),
            windKmh: Math.round(json.current.wind_speed_10m ?? 12),
            source: 'open-meteo',
          },
          error: null,
          code: 'OK',
        });
      }
    }
  } catch {
    // Fallback climatology if offline/sandboxed
  }

  const climatology: Record<string, { tempC: number; condition: string; windKmh: number }> = {
    MBA: { tempC: 30, condition: 'Coastal breeze', windKmh: 18 },
    UKA: { tempC: 29, condition: 'Sunny reef skies', windKmh: 16 },
    LAU: { tempC: 31, condition: 'Warm trade winds', windKmh: 19 },
    NYK: { tempC: 21, condition: 'Crisp highland sun', windKmh: 11 },
    KIS: { tempC: 27, condition: 'Lakeside warmth', windKmh: 14 },
    DXB: { tempC: 28, condition: 'Clear desert sun', windKmh: 15 },
    LHR: { tempC: 9, condition: 'Cool overcast', windKmh: 17 },
  };
  const fallback = climatology[airport.iata] ?? { tempC: 24, condition: 'Fair', windKmh: 12 };
  return NextResponse.json({
    success: true,
    data: { ...fallback, source: 'climatology' },
    error: null,
    code: 'OK',
  });
}
