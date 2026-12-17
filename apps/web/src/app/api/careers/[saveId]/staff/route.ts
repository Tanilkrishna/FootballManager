import { NextResponse } from 'next/server';
import { StaffService } from '@/server/services/staff.service';
import { handlePhase7ApiError } from '../_phase7Error';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const data = await StaffService.getStaffOverview(saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to fetch staff overview.');
  }
}
