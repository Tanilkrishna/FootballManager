import { NextResponse } from 'next/server';
import { MatchSimulationService } from '@/server/services/match-simulation.service';

export async function POST(
  _request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const result = await MatchSimulationService.simulateMatch(
      params.saveId,
      params.fixtureId
    );
    return NextResponse.json(result);
  } catch (error: any) {
    let status = 500;
    if (error.message?.includes('FixtureNotFound')) status = 404;
    else if (error.message?.includes('UnauthorizedFixture')) status = 403;
    else if (
      error.message?.includes('ConcurrentSimulationConflict') ||
      error.message?.includes('ActiveInteractiveSessionConflict') ||
      error.message?.includes('FixtureAlreadyCompleted') ||
      error.name === 'ConcurrencyConflictError'
    ) {
      status = 409;
    }
    else if (
      error.message?.includes('PreMatchPreparationNotReady') ||
      error.message?.includes('InvalidFixtureStatus') ||
      error.message?.includes('InvalidLineupState')
    ) {
      status = 400;
    }

    return NextResponse.json(
      { error: error.message || 'Failed to simulate match' },
      { status }
    );
  }
}
