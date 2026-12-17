import { NextResponse } from 'next/server';
import { z } from 'zod';
import { InteractiveMatchService } from '@/server/services/interactive-match.service';
import { handleSessionError } from '../_error';

const completeSchema = z.object({
  expectedVersion: z.number().int().min(1),
  requestId: z.string().min(1).max(128).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const body = await request.json();
    const parsed = completeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid complete match request', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const res = await InteractiveMatchService.completeMatch(
      params.saveId,
      params.fixtureId,
      parsed.data.expectedVersion,
      parsed.data.requestId
    );
    return NextResponse.json(res);
  } catch (error: any) {
    return handleSessionError(error, params.saveId, params.fixtureId);
  }
}
