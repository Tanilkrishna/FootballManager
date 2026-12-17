import { NextResponse } from 'next/server';
import { BoardService } from '@/server/services/board.service';
import { handlePhase7ApiError } from '../../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const body = await req.json();
    const action = body?.action as 'ACCEPT' | 'REJECT' | 'COUNTER';
    if (!['ACCEPT', 'REJECT', 'COUNTER'].includes(action)) {
      return NextResponse.json({ error: 'Invalid renewal action.' }, { status: 400 });
    }
    const data = await BoardService.respondToRenewalOffer(saveId, action, {
      requestedWeeklyWageEur: body?.requestedWeeklyWageEur,
      requestedDurationYears: body?.requestedDurationYears,
      expectedVersion: body?.expectedVersion,
    });
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to respond to renewal offer.');
  }
}
