import { NextResponse } from 'next/server';
import { ScoutingService } from '@/server/services/scouting.service';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const list = await ScoutingService.getShortlist(params.saveId);
    return NextResponse.json(list);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 500;
    return NextResponse.json(
      { error: error.message || 'Failed to retrieve shortlist' },
      { status }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const body = await request.json();
    const { playerId, priority, notes } = body;

    if (!playerId) {
      return NextResponse.json({ error: 'playerId is required' }, { status: 400 });
    }

    const entry = await ScoutingService.addToShortlist(params.saveId, playerId, priority, notes);
    return NextResponse.json({ success: true, entry });
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 400;
    return NextResponse.json(
      { error: error.message || 'Failed to add player to shortlist' },
      { status }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const { searchParams } = new URL(request.url);
    const playerId = searchParams.get('playerId');

    if (!playerId) {
      return NextResponse.json({ error: 'playerId query param is required' }, { status: 400 });
    }

    const removed = await ScoutingService.removeFromShortlist(params.saveId, playerId);
    return NextResponse.json({ success: removed });
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 400;
    return NextResponse.json(
      { error: error.message || 'Failed to remove player from shortlist' },
      { status }
    );
  }
}
