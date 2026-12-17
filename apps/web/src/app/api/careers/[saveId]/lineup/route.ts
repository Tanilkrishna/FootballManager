import { NextResponse } from 'next/server';
import { TacticsService } from '../../../../../server/services/tactics.service.ts';
import { updateLineupSchema } from '../../../../../lib/validation.ts';

export async function PUT(
  request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const body = await request.json();
    const parseResult = updateLineupSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: 'Invalid lineup submission', details: parseResult.error.format() },
        { status: 400 }
      );
    }

    const data = await TacticsService.updateLineup(params.saveId, parseResult.data);
    return NextResponse.json(data);
  } catch (error: any) {
    let status = 500;
    if (error.message?.includes('not found') || error.message?.includes('PlayerNotFound')) status = 404;
    else if (error.message?.includes('ConcurrencyConflict')) status = 409;
    else if (
      error.message?.includes('DuplicatePlayer') ||
      error.message?.includes('PlayerIneligible') ||
      error.message?.includes('InvalidLineup') ||
      error.message?.includes('UnauthorizedSelection')
    ) {
      status = 400;
    }

    return NextResponse.json(
      { error: error.message || 'Failed to update human manager lineup' },
      { status }
    );
  }
}
