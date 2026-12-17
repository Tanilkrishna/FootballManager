import { NextResponse } from 'next/server';
import { MatchSimulationService } from '@/server/services/match-simulation.service';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const sim = await MatchSimulationService.getMatchSimulation(params.saveId, params.fixtureId);
    if (!sim) {
      return NextResponse.json(
        { error: `Match simulation not found for fixture "${params.fixtureId}"` },
        { status: 404 }
      );
    }
    return NextResponse.json(sim);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to retrieve match simulation' },
      { status: 500 }
    );
  }
}
