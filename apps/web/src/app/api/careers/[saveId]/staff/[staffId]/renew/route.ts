import { NextResponse } from 'next/server';
import { StaffService } from '@/server/services/staff.service';
import { handlePhase7ApiError } from '../../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string; staffId: string }> }
) {
  try {
    const { saveId, staffId } = await params;
    const body = await req.json();
    const data = await StaffService.renewStaff(saveId, staffId, {
      newWeeklyWageEur: Number(body.newWeeklyWageEur),
      additionalYears: Number(body.additionalYears ?? 2),
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
    });
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to renew staff contract.');
  }
}
