import { NextResponse } from 'next/server';
import { MatchdayService } from '@/server/services/matchday.service';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const data = await MatchdayService.getPreparation(params.saveId, params.fixtureId);
    return NextResponse.json(data);
  } catch (error: any) {
    let status = 500;
    if (error.message?.includes('not found')) status = 404;
    else if (error.message?.includes('Unauthorized')) status = 403;

    return NextResponse.json(
      { error: error.message || 'Failed to retrieve match preparation' },
      { status }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const body = await request.json();

    if (
      !body ||
      !body.formationId ||
      !Array.isArray(body.starters) ||
      !Array.isArray(body.substitutePlayerIds) ||
      !body.teamInstructions ||
      typeof body.teamInstructions !== 'object'
    ) {
      return NextResponse.json(
        {
          error:
            'Invalid preparation payload: missing required formationId, starters array, substitutePlayerIds array, or teamInstructions',
        },
        { status: 400 }
      );
    }

    const data = await MatchdayService.savePreparation(params.saveId, params.fixtureId, body);
    return NextResponse.json(data);
  } catch (error: any) {
    let status = 500;
    if (error.message?.includes('not found')) status = 404;
    else if (error.message?.includes('Unauthorized')) status = 403;
    else if (error.message?.includes('ConcurrencyConflict')) status = 409;
    else if (error.message?.includes('Invalid') || error.message?.includes('Cannot prepare')) status = 400;

    return NextResponse.json(
      { error: error.message || 'Failed to save match preparation' },
      { status }
    );
  }
}
