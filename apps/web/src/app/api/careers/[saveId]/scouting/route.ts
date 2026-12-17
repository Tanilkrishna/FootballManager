import { NextResponse } from 'next/server';
import { ScoutingService } from '@/server/services/scouting.service';

export async function GET(
  request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const { searchParams } = new URL(request.url);

    const query = searchParams.get('query') || undefined;
    const position = searchParams.get('position') as any || undefined;
    const minAge = searchParams.get('minAge') ? parseInt(searchParams.get('minAge')!, 10) : undefined;
    const maxAge = searchParams.get('maxAge') ? parseInt(searchParams.get('maxAge')!, 10) : undefined;
    const minValuation = searchParams.get('minValuation') ? parseInt(searchParams.get('minValuation')!, 10) : undefined;
    const maxValuation = searchParams.get('maxValuation') ? parseInt(searchParams.get('maxValuation')!, 10) : undefined;
    const maxWage = searchParams.get('maxWage') ? parseInt(searchParams.get('maxWage')!, 10) : undefined;
    const nationality = searchParams.get('nationality') || undefined;
    const scoutingStatus = searchParams.get('scoutingStatus') as any || undefined;
    const sortField = searchParams.get('sortField') as any || undefined;
    const sortOrder = searchParams.get('sortOrder') as any || undefined;
    const page = searchParams.get('page') ? parseInt(searchParams.get('page')!, 10) : 1;
    const pageSize = searchParams.get('pageSize') ? parseInt(searchParams.get('pageSize')!, 10) : 25;

    const result = await ScoutingService.searchPlayers(params.saveId, {
      query,
      position,
      minAge,
      maxAge,
      minValuation,
      maxValuation,
      maxWage,
      nationality,
      scoutingStatus,
      sortField,
      sortOrder,
      page,
      pageSize,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 500;
    return NextResponse.json(
      { error: error.message || 'Failed to search scouting database' },
      { status }
    );
  }
}
