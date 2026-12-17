import { NextResponse } from 'next/server';
import { z } from 'zod';
import { InteractiveMatchService } from '@/server/services/interactive-match.service';
import { handleSessionError } from '../_error';

const substituteSchema = z.object({
  expectedVersion: z.number().int().min(1),
  requestId: z.string().min(1).max(128).optional(),
  substitutions: z
    .array(
      z.object({
        playerOutId: z.string().min(1),
        playerInId: z.string().min(1),
      })
    )
    .min(1)
    .max(6),
});

export async function POST(
  request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const body = await request.json();
    const parsed = substituteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid substitution payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const res = await InteractiveMatchService.applySubstitutions(
      params.saveId,
      params.fixtureId,
      parsed.data.substitutions,
      parsed.data.expectedVersion,
      parsed.data.requestId
    );
    return NextResponse.json(res);
  } catch (error: any) {
    return handleSessionError(error, params.saveId, params.fixtureId);
  }
}
