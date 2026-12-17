import { NextResponse } from 'next/server';
import { TrainingService } from '@/server/services/training.service';
import { handlePhase7ApiError } from '../_phase7Error';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const data = await TrainingService.getTrainingOverview(saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to fetch training overview.');
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const body = await req.json();
    const data = await TrainingService.updateTraining(saveId, {
      schedule: body.schedule,
      playerPlan: body.playerPlan,
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
    });
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to update training settings.');
  }
}
