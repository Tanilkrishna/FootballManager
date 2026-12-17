import { NextResponse } from 'next/server';
import { z } from 'zod';
import { InteractiveMatchService } from '@/server/services/interactive-match.service';
import { handleSessionError } from '../_error';

const advanceSchema = z.object({
  minutes: z.number().int().min(1).max(30).default(1),
  expectedVersion: z.number().int().min(1),
  requestId: z.string().min(1).max(128).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const body = await request.json();
    const parsed = advanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid advance request', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const res = await InteractiveMatchService.advanceSession(
      params.saveId,
      params.fixtureId,
      parsed.data.minutes,
      parsed.data.expectedVersion,
      parsed.data.requestId
    );
    return NextResponse.json(res);
  } catch (error: any) {
    return handleSessionError(error, params.saveId, params.fixtureId);
  }
}
