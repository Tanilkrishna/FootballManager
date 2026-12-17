import { NextResponse } from 'next/server';
import { ScoutingService } from '@/server/services/scouting.service';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string; playerId: string } }
) {
  try {
    const data = await ScoutingService.getPlayerProfile(params.saveId, params.playerId);
    return NextResponse.json(data);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 500;
    return NextResponse.json(
      { error: error.message || 'Failed to retrieve player profile' },
      { status }
    );
  }
}
