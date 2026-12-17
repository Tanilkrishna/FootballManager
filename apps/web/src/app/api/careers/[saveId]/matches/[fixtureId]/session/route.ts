import { NextResponse } from 'next/server';
import { InteractiveMatchService } from '@/server/services/interactive-match.service';
import { handleSessionError } from './_error';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const res = await InteractiveMatchService.inspectSession(params.saveId, params.fixtureId);
    return NextResponse.json(res);
  } catch (error: any) {
    return handleSessionError(error, params.saveId, params.fixtureId);
  }
}

export async function POST(
  _request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const res = await InteractiveMatchService.startOrResumeSession(params.saveId, params.fixtureId);
    return NextResponse.json(res);
  } catch (error: any) {
    return handleSessionError(error, params.saveId, params.fixtureId);
  }
}
