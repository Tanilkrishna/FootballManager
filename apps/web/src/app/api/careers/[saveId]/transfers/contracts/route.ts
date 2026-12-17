import { NextResponse } from 'next/server';
import { TransferService } from '@/server/services/transfer.service';

export async function POST(
  request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const body = await request.json();
    const {
      playerId,
      weeklyWageEur,
      durationYears = 3,
      squadRole = 'FIRST_TEAM',
      signingBonusEur,
      releaseClauseEur,
    } = body;

    if (!playerId || weeklyWageEur === undefined) {
      return NextResponse.json(
        { error: 'playerId and weeklyWageEur are required' },
        { status: 400 }
      );
    }

    const result = await TransferService.submitContractProposal(params.saveId, {
      playerId,
      weeklyWageEur: Number(weeklyWageEur),
      durationYears: Number(durationYears),
      squadRole,
      signingBonusEur: signingBonusEur ? Number(signingBonusEur) : undefined,
      releaseClauseEur: releaseClauseEur ? Number(releaseClauseEur) : undefined,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 400;
    return NextResponse.json(
      { error: error.message || 'Failed to submit contract proposal' },
      { status }
    );
  }
}
