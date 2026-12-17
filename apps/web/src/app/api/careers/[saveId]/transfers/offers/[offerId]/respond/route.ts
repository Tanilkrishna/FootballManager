import { NextResponse } from 'next/server';
import { TransferService } from '@/server/services/transfer.service';

export async function POST(
  request: Request,
  { params }: { params: { saveId: string; offerId: string } }
) {
  try {
    const body = await request.json();
    const { action, counterFeeEur, isBuyerResponse } = body;

    if (!action || !['ACCEPT', 'REJECT', 'COUNTER'].includes(action)) {
      return NextResponse.json(
        { error: 'Valid action (ACCEPT, REJECT, COUNTER) is required' },
        { status: 400 }
      );
    }

    let result;
    if (isBuyerResponse) {
      result = await TransferService.respondToOutgoingCounter(
        params.saveId,
        params.offerId,
        action,
        counterFeeEur ? Number(counterFeeEur) : undefined
      );
    } else {
      result = await TransferService.respondToIncomingOffer(
        params.saveId,
        params.offerId,
        action,
        counterFeeEur ? Number(counterFeeEur) : undefined
      );
    }

    return NextResponse.json(result);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 400;
    return NextResponse.json(
      { error: error.message || 'Failed to respond to offer' },
      { status }
    );
  }
}
