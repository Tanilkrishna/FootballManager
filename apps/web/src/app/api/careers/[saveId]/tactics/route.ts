import { NextResponse } from 'next/server';
import { TacticsService } from '../../../../../server/services/tactics.service.ts';
import { updateTacticsSchema } from '../../../../../lib/validation.ts';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const data = await TacticsService.getTactics(params.saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 500;
    return NextResponse.json(
      { error: error.message || 'Failed to retrieve tactics state' },
      { status }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const body = await request.json();
    const parseResult = updateTacticsSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: 'Invalid tactical parameters', details: parseResult.error.format() },
        { status: 400 }
      );
    }

    const data = await TacticsService.updateTactics(params.saveId, parseResult.data);
    return NextResponse.json(data);
  } catch (error: any) {
    let status = 500;
    if (error.message?.includes('not found')) status = 404;
    else if (error.message?.includes('ConcurrencyConflict')) status = 409;
    else if (error.message?.includes('Invalid')) status = 400;

    return NextResponse.json(
      { error: error.message || 'Failed to update tactical instructions' },
      { status }
    );
  }
}
