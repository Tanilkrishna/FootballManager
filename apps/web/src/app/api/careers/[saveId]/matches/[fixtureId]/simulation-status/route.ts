import { NextResponse } from 'next/server';
import { worldRepository } from '@/server/db/client';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const record = await worldRepository.loadMatchSimulation(params.saveId, params.fixtureId);
    if (!record) {
      return NextResponse.json({
        status: 'NOT_STARTED',
        isCompleted: false,
      });
    }

    return NextResponse.json({
      status: record.status,
      isCompleted: record.status === 'COMPLETED',
      homeScore: record.homeScore,
      awayScore: record.awayScore,
      simulationId: record.id,
      completedAt: record.completedAt,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to check simulation status' },
      { status: 500 }
    );
  }
}
