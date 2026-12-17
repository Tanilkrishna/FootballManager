import { NextResponse } from 'next/server';
import { MatchSimulationService } from '@/server/services/match-simulation.service';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const data = await MatchSimulationService.getMatchStatistics(
      params.saveId,
      params.fixtureId
    );
    return NextResponse.json(data);
  } catch (error: any) {
    let status = 500;
    if (error.message?.includes('SimulationNotFound')) status = 404;
    return NextResponse.json(
      { error: error.message || 'Failed to retrieve match statistics' },
      { status }
    );
  }
}
