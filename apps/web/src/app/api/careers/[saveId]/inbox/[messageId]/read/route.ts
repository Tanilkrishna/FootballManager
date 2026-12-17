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
    const data = await InboxService.markRead(
      saveId,
      messageId,
      body?.expectedVersion,
      Boolean(body?.unread)
    );
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to update inbox message.');
  }
}
