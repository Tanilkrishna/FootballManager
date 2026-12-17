import { NextResponse } from 'next/server';
import { JobMarketService } from '@/server/services/job-market.service';
import { handlePhase7ApiError } from '../_phase7Error';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const data = await JobMarketService.getJobMarketState(saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to fetch job market.');
  }
}
