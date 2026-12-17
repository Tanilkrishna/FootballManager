import { NextRequest, NextResponse } from 'next/server';
import { ClubService } from '@/server/services/club.service';
import { clubQuerySchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawQuery = {
      search: searchParams.get('search') || undefined,
      competitionId: searchParams.get('competitionId') || undefined,
      country: searchParams.get('country') || undefined,
      sortBy: searchParams.get('sortBy') || undefined,
      sortOrder: searchParams.get('sortOrder') || undefined,
      page: searchParams.get('page') || undefined,
      limit: searchParams.get('limit') || undefined,
    };

    const parsedQuery = clubQuerySchema.parse(rawQuery);
    const result = await ClubService.listClubs(parsedQuery);

    return NextResponse.json(result);
  } catch (err: any) {
    if (err.name === 'ZodError') {
      return NextResponse.json(
        { error: 'Validation Error', details: err.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err.message || 'Failed to retrieve clubs.' },
      { status: 500 }
    );
  }
}
