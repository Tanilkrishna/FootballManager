import { NextResponse } from 'next/server';
import { SquadOperationsService } from '@/server/services/squad-operations.service';
import { handlePhase7ApiError } from '../../../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string; playerId: string }> }
) {
  try {
    const { saveId, playerId } = await params;
    const body = await req.json();
    const result = await SquadOperationsService.handleContractRenewal(saveId, playerId, {
      action: body.action,
      proposalId: body.proposalId,
      weeklyWageEur: body.weeklyWageEur,
      durationYears: body.durationYears,
      squadRole: body.squadRole,
      signingBonusEur: body.signingBonusEur,
      agentFeeEur: body.agentFeeEur,
      releaseClauseEur: body.releaseClauseEur,
      expectedVersion: Number(body.expectedVersion),
    });
    return NextResponse.json(result);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to process contract renewal.');
  }
}
