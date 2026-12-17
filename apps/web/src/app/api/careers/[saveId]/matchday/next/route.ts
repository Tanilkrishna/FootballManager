import { NextResponse } from 'next/server';
import { MatchdayService } from '@/server/services/matchday.service';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const data = await MatchdayService.getNextFixtureContext(params.saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 500;
    return NextResponse.json(
      { error: error.message || 'Failed to retrieve next fixture context' },
      { status }
    );
  }
}
