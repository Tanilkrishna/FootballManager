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
      type = 'PERMANENT',
      offeredFeeEur,
      installments,
      sellOnPercentage,
      loanDurationMonths,
      loanFeeEur,
      loanWageContributionPct,
      buyOptionEur,
    } = body;

    if (!playerId || offeredFeeEur === undefined) {
      return NextResponse.json(
        { error: 'playerId and offeredFeeEur are required' },
        { status: 400 }
      );
    }

    const result = await TransferService.submitTransferOffer(params.saveId, {
      playerId,
      type,
      offeredFeeEur: Number(offeredFeeEur),
      installments,
      sellOnPercentage: sellOnPercentage ? Number(sellOnPercentage) : undefined,
      loanDurationMonths: loanDurationMonths ? Number(loanDurationMonths) : undefined,
      loanFeeEur: loanFeeEur ? Number(loanFeeEur) : undefined,
      loanWageContributionPct: loanWageContributionPct ? Number(loanWageContributionPct) : undefined,
      buyOptionEur: buyOptionEur ? Number(buyOptionEur) : undefined,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 400;
    return NextResponse.json(
      { error: error.message || 'Failed to submit transfer offer' },
      { status }
    );
  }
}
