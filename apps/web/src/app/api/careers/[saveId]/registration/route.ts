import { NextResponse } from 'next/server';
import { SquadOperationsService } from '@/server/services/squad-operations.service';
import { handlePhase7ApiError } from '../_phase7Error';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const data = await SquadOperationsService.getRegistrationState(saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to fetch squad registration.');
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const body = await req.json();
    const result = await SquadOperationsService.submitRegistration(
      saveId,
      body.playerIds,
      Number(body.expectedVersion)
    );
    return NextResponse.json(result);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to update squad registration.');
  }
}
