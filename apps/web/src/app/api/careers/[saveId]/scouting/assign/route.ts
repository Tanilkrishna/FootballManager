import { NextResponse } from 'next/server';
import { ScoutingService } from '@/server/services/scouting.service';

export async function POST(
  request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const body = await request.json();
    const { scoutId, targetPlayerId, durationDays } = body;

    if (!scoutId || !targetPlayerId) {
      return NextResponse.json(
        { error: 'scoutId and targetPlayerId are required' },
        { status: 400 }
      );
    }

    const assignment = await ScoutingService.assignScoutToPlayer(
      params.saveId,
      scoutId,
      targetPlayerId,
      durationDays || 14
    );

    return NextResponse.json({ success: true, assignment });
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 400;
    return NextResponse.json(
      { error: error.message || 'Failed to assign scout' },
      { status }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const { searchParams } = new URL(request.url);
    const assignmentId = searchParams.get('assignmentId');

    if (!assignmentId) {
      return NextResponse.json(
        { error: 'assignmentId query param is required' },
        { status: 400 }
      );
    }

    const cancelled = await ScoutingService.cancelAssignment(params.saveId, assignmentId);
    return NextResponse.json({ success: cancelled });
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 400;
    return NextResponse.json(
      { error: error.message || 'Failed to cancel assignment' },
      { status }
    );
  }
}
