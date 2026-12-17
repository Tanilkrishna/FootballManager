import { NextResponse } from 'next/server';
import { SquadService } from '../../../../../../server/services/squad.service.ts';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string } }
) {
  try {
    const data = await SquadService.getSquadDynamics(params.saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : error.message?.includes('ManagerUnemployed') ? 400 : 500;
    return NextResponse.json(
      { error: error.message || 'Failed to load squad dynamics' },
      { status }
    );
  }
}
