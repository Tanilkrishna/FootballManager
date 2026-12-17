import { NextRequest, NextResponse } from 'next/server';
import { ArchivesService } from '@/server/services/archives.service';

/**
 * GET /api/careers/[saveId]/archives
 * Paginated, read-only access to career historical archives (fixtures, players, transactions, storage stats).
 */
export async function GET(
  req: NextRequest,
  context: { params: { saveId: string } }
) {
  try {
    const saveId = context.params.saveId;
    const { searchParams } = new URL(req.url);
    const result = await ArchivesService.query(saveId, {
      type: searchParams.get('type') || undefined,
      season: searchParams.get('season') || undefined,
      competitionId: searchParams.get('competitionId') || undefined,
      clubId: searchParams.get('clubId') || undefined,
      recordType: searchParams.get('recordType') || undefined,
      limit: searchParams.get('limit') ? Number(searchParams.get('limit')) : undefined,
      offset: searchParams.get('offset') ? Number(searchParams.get('offset')) : undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || 'Failed to query career archives' },
      { status: 500 }
    );
  }
}
