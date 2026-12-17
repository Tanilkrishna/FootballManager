import { NextResponse } from 'next/server';
import { InfrastructureService } from '@/server/services/infrastructure.service';
import { handlePhase7ApiError } from '../_phase7Error';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const data = await InfrastructureService.getInfrastructureOverview(saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to fetch infrastructure overview.');
  }
}
