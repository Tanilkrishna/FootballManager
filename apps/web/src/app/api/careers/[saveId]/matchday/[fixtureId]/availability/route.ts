import { NextResponse } from 'next/server';
import { MatchdayService } from '@/server/services/matchday.service';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const data = await MatchdayService.getSquadAvailability(params.saveId, params.fixtureId);
    return NextResponse.json(data);
  } catch (error: any) {
    let status = 500;
    if (error.message?.includes('not found')) status = 404;
    else if (error.message?.includes('Unauthorized')) status = 403;

    return NextResponse.json(
      { error: error.message || 'Failed to retrieve squad availability' },
      { status }
    );
  }
}
