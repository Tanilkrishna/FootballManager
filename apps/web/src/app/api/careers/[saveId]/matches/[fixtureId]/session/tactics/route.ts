import { NextResponse } from 'next/server';
import { z } from 'zod';
import { InteractiveMatchService } from '@/server/services/interactive-match.service';
import { handleSessionError } from '../_error';

const tacticsSchema = z.object({
  expectedVersion: z.number().int().min(1),
  requestId: z.string().min(1).max(128).optional(),
  tactics: z.object({
    formation: z.enum(['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2', '3-4-3']).optional(),
    mentality: z.enum(['VERY_DEFENSIVE', 'DEFENSIVE', 'BALANCED', 'ATTACKING', 'VERY_ATTACKING']).optional(),
    tempo: z.enum(['SLOW', 'NORMAL', 'FAST']).optional(),
    pressingIntensity: z.enum(['LOW', 'BALANCED', 'HIGH']).optional(),
    defensiveLine: z.enum(['DEEP', 'BALANCED', 'HIGH']).optional(),
    width: z.enum(['NARROW', 'BALANCED', 'WIDE']).optional(),
    passingStyle: z.enum(['SHORT', 'MIXED', 'DIRECT']).optional(),
    buildUp: z.enum(['PATIENT', 'MIXED', 'FAST_TRANSITION']).optional(),
    defensiveTransition: z.enum(['REGROUP', 'COUNTER_PRESS']).optional(),
    counterAttack: z.boolean().optional(),
  }),
});

export async function PATCH(
  request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const body = await request.json();
    const parsed = tacticsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid tactical adjustment payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const res = await InteractiveMatchService.applyTactics(
      params.saveId,
      params.fixtureId,
      parsed.data.tactics,
      parsed.data.expectedVersion,
      parsed.data.requestId
    );
    return NextResponse.json(res);
  } catch (error: any) {
    return handleSessionError(error, params.saveId, params.fixtureId);
  }
}
