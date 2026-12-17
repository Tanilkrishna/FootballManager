import { NextResponse } from 'next/server';
import { JobMarketService } from '@/server/services/job-market.service';
import { handlePhase7ApiError } from '../../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string; vacancyId: string }> }
) {
  try {
    const { saveId, vacancyId } = await params;
    const body = await req.json().catch(() => ({}));
    const data = await JobMarketService.applyToVacancy(saveId, vacancyId, body?.expectedVersion);
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to submit job application.');
  }
}
