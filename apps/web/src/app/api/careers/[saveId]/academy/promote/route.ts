import { NextResponse } from 'next/server';
import { AcademyService } from '@/server/services/academy.service';
import { handlePhase7ApiError } from '../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const body = await req.json();
    const data = await AcademyService.promotePlayer(saveId, {
      playerId: String(body.playerId),
      weeklyWageEur: body.weeklyWageEur !== undefined ? Number(body.weeklyWageEur) : undefined,
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
    });
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to promote academy player.');
  }
}
