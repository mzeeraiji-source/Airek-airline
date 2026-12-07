import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/store';
import { getDeploymentStatus } from '@/lib/env';

export async function GET(req: NextRequest) {
  const db = getDb();
  const deployment = getDeploymentStatus(req.nextUrl.origin);
  return NextResponse.json({
    success: true,
    data: {
      status: 'ok',
      platform: deployment.platform,
      environment: deployment.environment,
      storageMode: deployment.storageMode,
      appUrl: deployment.appUrl,
      gitCommitSha: deployment.gitCommitSha,
      flightsCount: db.flights.length,
      fxRate: db.fxRate.rate,
      timestamp: new Date().toISOString(),
    },
    error: null,
    code: 'OK',
  });
}
