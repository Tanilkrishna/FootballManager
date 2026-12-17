import { NextResponse } from 'next/server';
import { SquadService } from '../../../../../server/services/squad.service.ts';
import type { ExtendedSquadRole, PromiseType } from '@fbm/engine';

const VALID_PROMISE_TYPES = new Set<PromiseType>([
  'PLAYING_TIME',
  'CONTRACT_REVIEW',
  'LOAN_OPPORTUNITY',
  'TRANSFER_CONSIDERATION',
  'SQUAD_ROLE_ADJUSTMENT',
]);

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const data = await SquadService.getClubPromises(params.saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : error.message?.includes('ManagerUnemployed') ? 400 : 500;
    return NextResponse.json(
      { error: error.message || 'Failed to load promises' },
      { status }
    );
  }
}

export async function POST(
  req: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const body = await req.json().catch(() => ({}));
    const playerId = String(body?.playerId || '').trim();
    const type = body?.type as PromiseType;
    if (!playerId || !type || !VALID_PROMISE_TYPES.has(type)) {
      return NextResponse.json({ error: 'Invalid playerId or promise type.' }, { status: 400 });
    }
    const result = await SquadService.createPlayerPromise(params.saveId, playerId, type, {
      targetRole: body?.targetRole as ExtendedSquadRole | undefined,
      durationDays: typeof body?.durationDays === 'number' ? body.durationDays : undefined,
      expectedVersion: typeof body?.expectedVersion === 'number' ? body.expectedVersion : undefined,
    });
    return NextResponse.json(result);
  } catch (error: any) {
    const msg = error?.message || '';
    if (msg.startsWith('ConcurrencyConflict:')) return NextResponse.json({ error: msg }, { status: 409 });
    if (msg.startsWith('PlayerNotFound:')) return NextResponse.json({ error: msg }, { status: 404 });
    if (msg.startsWith('DuplicatePromise:') || msg.startsWith('ManagerUnemployed:')) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json({ error: msg || 'Failed to create promise.' }, { status: 500 });
  }
}
