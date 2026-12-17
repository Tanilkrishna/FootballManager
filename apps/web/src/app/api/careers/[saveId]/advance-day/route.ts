import { NextRequest, NextResponse } from 'next/server';
import { CareerService } from '@/server/services/career.service';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: { saveId: string } }
) {
  try {
    const { saveId } = params;
    if (!saveId) {
      return NextResponse.json({ error: 'Save ID is required' }, { status: 400 });
    }

    let expectedVersion: number | undefined;
    let mode: 'DAY' | 'NEXT_MATCH' = 'DAY';
    let maxDaysAhead: number | undefined;
    try {
      const body = await request.json();
      if (typeof body?.expectedVersion === 'number') {
        expectedVersion = body.expectedVersion;
      }
      if (body?.mode !== undefined) {
        mode = body.mode;
      }
      if (typeof body?.maxDaysAhead === 'number') {
        maxDaysAhead = body.maxDaysAhead;
      }
    } catch {
      // Body is optional
    }

    const result = await CareerService.advanceCareerDay(saveId, expectedVersion, {
      mode,
      maxDaysAhead,
      humanMatchPolicy: 'SKIP_HUMAN_FIXTURES',
    });

    return NextResponse.json(result);
  } catch (err: any) {
    let status = 500;
    if (err.message?.includes('not found')) status = 404;
    else if (
      err.message?.includes('InvalidProgressionMode') ||
      err.message?.includes('NoUpcomingFixture') ||
      err.message?.includes('ManagerRetired')
    ) {
      status = 400;
    } else if (
      err.message?.includes('ConcurrencyConflict') ||
      err.message?.includes('PostMatchProcessingPending') ||
      err.message?.includes('ActiveMatchSessionPending')
    ) {
      status = 409;
    }

    return NextResponse.json(
      { error: err.message || 'Failed to advance day.' },
      { status }
    );
  }
}
