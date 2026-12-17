import { NextResponse } from 'next/server';
import { SquadService } from '../../../../../../../server/services/squad.service.ts';
import type { InteractionType } from '@fbm/engine';

const VALID_TYPES = new Set<InteractionType>([
  'PRAISE_PERFORMANCE',
  'CRITICIZE_PERFORMANCE',
  'PRAISE_TRAINING',
  'DISCUSS_PLAYING_TIME',
  'DISCUSS_CONTRACT',
  'DISCUSS_TRANSFER',
  'WELCOME_SIGNING',
  'DISCUSS_LEADERSHIP',
  'ENCOURAGE_INJURED',
  'ADDRESS_BROKEN_PROMISE',
]);

export async function POST(
  req: Request,
  { params }: { params: { saveId: string; playerId: string } }
) {
  try {
    const body = await req.json().catch(() => ({}));
    const type = body?.type as InteractionType;
    if (!type || !VALID_TYPES.has(type)) {
      return NextResponse.json({ error: 'Invalid interaction type.' }, { status: 400 });
    }
    const result = await SquadService.interactWithPlayer(
      params.saveId,
      params.playerId,
      type,
      typeof body?.expectedVersion === 'number' ? body.expectedVersion : undefined
    );
    return NextResponse.json(result);
  } catch (error: any) {
    const msg = error?.message || '';
    if (msg.startsWith('ConcurrencyConflict:')) {
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    if (msg.startsWith('PlayerNotFound:')) {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (msg.startsWith('InteractionRejected:') || msg.startsWith('ManagerUnemployed:')) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json({ error: msg || 'Interaction failed.' }, { status: 500 });
  }
}
