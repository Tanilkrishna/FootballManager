import { NextResponse } from 'next/server';
import { MatchdayService } from '@/server/services/matchday.service';

export async function POST(
  request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const body = await request.json().catch(() => ({}));
    const data = await MatchdayService.markPreparationReady(
      params.saveId,
      params.fixtureId,
      body?.expectedVersion
    );
    return NextResponse.json(data);
  } catch (error: any) {
    let status = 500;
    if (error.message?.includes('not found')) status = 404;
    else if (error.message?.includes('Unauthorized')) status = 403;
    else if (error.message?.includes('ConcurrencyConflict')) status = 409;
    else if (error.message?.includes('Cannot mark preparation READY') || error.message?.includes('validation error')) {
      status = 400;
    }

    return NextResponse.json(
      { error: error.message || 'Failed to mark match preparation as ready' },
      { status }
    );
  }
}
