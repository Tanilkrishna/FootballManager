import { NextResponse } from 'next/server';
import { ManagerCareerService } from '@/server/services/manager-career.service';
import { handlePhase7ApiError } from '../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const body = await req.json().catch(() => ({}));
    const data = await ManagerCareerService.resign(saveId, body?.expectedVersion);
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to process resignation.');
  }
}
