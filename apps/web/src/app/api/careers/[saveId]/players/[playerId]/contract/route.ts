import { NextResponse } from 'next/server';
import { SquadOperationsService } from '@/server/services/squad-operations.service';
import { handlePhase7ApiError } from '../../../_phase7Error';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ saveId: string; playerId: string }> }
) {
  try {
    const { saveId, playerId } = await params;
    const data = await SquadOperationsService.getPlayerContractState(saveId, playerId);
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to load player contract state.');
  }
}
