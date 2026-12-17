import { NextResponse } from 'next/server';
import { SquadOperationsService } from '@/server/services/squad-operations.service';
import { handlePhase7ApiError } from '../../../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string; loanId: string }> }
) {
  try {
    const { saveId, loanId } = await params;
    const body = await req.json().catch(() => ({}));
    const result = await SquadOperationsService.recallLoan(
      saveId,
      loanId,
      Number(body.expectedVersion)
    );
    return NextResponse.json(result);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to recall loaned player.');
  }
}
