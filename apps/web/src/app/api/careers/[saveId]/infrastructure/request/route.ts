import { NextResponse } from 'next/server';
import { InfrastructureService } from '@/server/services/infrastructure.service';
import { handlePhase7ApiError } from '../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const body = await req.json();
    const data = await InfrastructureService.submitBoardRequest(saveId, {
      type: body.type,
      facilityType: body.facilityType,
      requestedAmountEur: body.requestedAmountEur !== undefined ? Number(body.requestedAmountEur) : undefined,
      requestedLevels: body.requestedLevels !== undefined ? Number(body.requestedLevels) : undefined,
      requestedSeats: body.requestedSeats !== undefined ? Number(body.requestedSeats) : undefined,
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
    });
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to submit board infrastructure request.');
  }
}
