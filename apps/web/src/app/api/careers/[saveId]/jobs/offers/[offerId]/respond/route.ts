import { NextResponse } from 'next/server';
import { JobMarketService } from '@/server/services/job-market.service';
import { handlePhase7ApiError } from '../../../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string; offerId: string }> }
) {
  try {
    const { saveId, offerId } = await params;
    const body = await req.json();
    const action = body?.action as 'ACCEPT' | 'REJECT' | 'COUNTER';
    if (!['ACCEPT', 'REJECT', 'COUNTER'].includes(action)) {
      return NextResponse.json({ error: 'Invalid offer response action.' }, { status: 400 });
    }
    const data = await JobMarketService.respondToOffer(saveId, offerId, action, {
      requestedWeeklyWageEur: body?.requestedWeeklyWageEur,
      requestedDurationYears: body?.requestedDurationYears,
      requestedSigningBonusEur: body?.requestedSigningBonusEur,
      expectedVersion: body?.expectedVersion,
    });
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to respond to job offer.');
  }
}
