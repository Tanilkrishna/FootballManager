import { NextRequest, NextResponse } from 'next/server';
import { ClubService } from '@/server/services/club.service';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: { clubId: string } }
) {
  try {
    const { clubId } = params;
    if (!clubId) {
      return NextResponse.json({ error: 'Club ID is required' }, { status: 400 });
    }

    const result = await ClubService.getClubDetails(clubId);
    if (!result) {
      return NextResponse.json(
        { error: `Club with ID "${clubId}" was not found.` },
        { status: 404 }
      );
    }

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to retrieve club details.' },
      { status: 500 }
    );
  }
}
