import { NextResponse } from 'next/server';
import { StaffService } from '@/server/services/staff.service';
import { handlePhase7ApiError } from '../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const body = await req.json();
    const data = await StaffService.hireStaff(saveId, {
      candidateId: String(body.candidateId),
      offeredWeeklyWageEur: Number(body.offeredWeeklyWageEur),
      contractYears: Number(body.contractYears ?? 2),
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
    });
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to hire staff member.');
  }
}
