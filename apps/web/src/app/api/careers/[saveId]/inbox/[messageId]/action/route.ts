import { NextResponse } from 'next/server';
import { InboxService } from '@/server/services/inbox.service';
import { handlePhase7ApiError } from '../../../_phase7Error';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string; messageId: string }> }
) {
  try {
    const { saveId, messageId } = await params;
    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    if (
      !action ||
      ![
        'ACCEPT',
        'REJECT',
        'COUNTER',
        'FINALIZE',
        'ACKNOWLEDGE',
        'PROMISE_PLAYING_TIME',
        'PROMISE_LOAN',
        'TRANSFER_LIST',
      ].includes(action)
    ) {
      return NextResponse.json(
        { error: 'Invalid inbox action.' },
        { status: 400 }
      );
    }

    const data = await InboxService.resolveDecision(saveId, messageId, {
      action,
      expectedVersion: body?.expectedVersion,
      counterFeeEur: body?.counterFeeEur !== undefined ? Number(body.counterFeeEur) : undefined,
      requestedWeeklyWageEur:
        body?.requestedWeeklyWageEur !== undefined ? Number(body.requestedWeeklyWageEur) : undefined,
      requestedDurationYears:
        body?.requestedDurationYears !== undefined ? Number(body.requestedDurationYears) : undefined,
      requestedSigningBonusEur:
        body?.requestedSigningBonusEur !== undefined ? Number(body.requestedSigningBonusEur) : undefined,
    });
    return NextResponse.json(data);
  } catch (error: any) {
    const msg = error?.message || '';
    if (
      msg.startsWith('DecisionExpired:') ||
      msg.startsWith('DecisionAlreadyResolved:') ||
      msg.startsWith('InvalidInboxAction:')
    ) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (msg.startsWith('InboxMessageNotFound:')) {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (msg.startsWith('Unauthorized:')) {
      return NextResponse.json({ error: msg }, { status: 403 });
    }
    return handlePhase7ApiError(error, 'Failed to resolve inbox decision.');
  }
}
