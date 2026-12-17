import { NextRequest, NextResponse } from 'next/server';
import { CareerService } from '@/server/services/career.service';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: { saveId: string } }
) {
  try {
    const { saveId } = params;
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);

    const club = world.clubs.find((c) => c.id === metadata.clubId);

    return NextResponse.json({
      saveId,
      metadata,
      club: club ? { id: club.id, name: club.name, shortName: club.shortName } : null,
      currentDate: world.currentDate.toISOString(),
      currentSeason: world.currentSeason,
    });
  } catch (err: any) {
    const status = err.message?.includes('not found') ? 404 : 500;
    return NextResponse.json({ error: err.message }, { status });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { saveId: string } }
) {
  try {
    const { saveId } = params;
    const result = await CareerService.deleteCareer(saveId);
    return NextResponse.json(result);
  } catch (err: any) {
    const msg = err?.message || '';
    const status = msg.startsWith('CareerNotFound:')
      ? 404
      : msg.startsWith('ActiveProcessingConflict:')
      ? 409
      : 500;
    return NextResponse.json({ error: msg || 'Failed to delete career save.' }, { status });
  }
}
