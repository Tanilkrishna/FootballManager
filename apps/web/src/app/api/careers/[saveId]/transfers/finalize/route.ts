import { NextResponse } from 'next/server';
import { TransferService } from '@/server/services/transfer.service';

export async function POST(
  request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const body = await request.json();
    const { offerId } = body;

    if (!offerId) {
      return NextResponse.json({ error: 'offerId is required' }, { status: 400 });
    }

    const record = await TransferService.finalizeTransfer(params.saveId, offerId);
    return NextResponse.json({ success: true, transfer: record });
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 400;
    return NextResponse.json(
      { error: error.message || 'Failed to finalize transfer' },
      { status }
    );
  }
}
