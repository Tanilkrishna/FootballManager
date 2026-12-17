import { NextResponse } from 'next/server';
import { PostMatchProcessingService } from '@/server/services/post-match-processing.service';
import { worldRepository } from '@/server/db/client';

export async function POST(
  request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    let body: any = {};
    try {
      body = await request.json();
    } catch {
      // Empty or absent body is valid
    }

    if (body.action === 'renew') {
      if (!body.lockToken || body.fencingVersion === undefined) {
        return NextResponse.json(
          { error: 'Missing required lockToken or fencingVersion for lease renewal.' },
          { status: 400 }
        );
      }
      const record = await PostMatchProcessingService.renewLease(
        params.saveId,
        params.fixtureId,
        body.lockToken,
        Number(body.fencingVersion),
        body.extendMs
      );
      return NextResponse.json({ success: true, record });
    }

    const result = await PostMatchProcessingService.processPostMatch(
      params.saveId,
      params.fixtureId,
      {
        lockTimeoutMs: body.lockTimeoutMs,
      }
    );

    return NextResponse.json(result);
  } catch (error: any) {
    let status = 500;
    if (error.message?.includes('FixtureNotFound')) status = 404;
    else if (
      error.message?.includes('FixtureNotCompleted') ||
      error.message?.includes('MatchSimulationNotCompleted')
    ) {
      status = 400;
    } else if (
      error.name === 'ConcurrencyConflictError' ||
      error.message?.includes('ConcurrentProcessingConflict') ||
      error.name === 'StaleFencingTokenError' ||
      error.message?.includes('StaleFencingToken')
    ) {
      status = 409;
    }

    return NextResponse.json(
      { error: error.message || 'Failed to process post-match' },
      { status }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const body = await request.json();
    if (!body.lockToken || body.fencingVersion === undefined) {
      return NextResponse.json(
        { error: 'Missing required lockToken or fencingVersion for lease renewal.' },
        { status: 400 }
      );
    }
    const record = await PostMatchProcessingService.renewLease(
      params.saveId,
      params.fixtureId,
      body.lockToken,
      Number(body.fencingVersion),
      body.extendMs
    );
    return NextResponse.json({ success: true, record });
  } catch (error: any) {
    let status = 500;
    if (
      error.name === 'StaleFencingTokenError' ||
      error.message?.includes('StaleFencingToken')
    ) {
      status = 409;
    }
    return NextResponse.json(
      { error: error.message || 'Failed to renew post-match lease' },
      { status }
    );
  }
}

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string; fixtureId: string } }
) {
  try {
    const status = await PostMatchProcessingService.getProcessingStatus(
      params.saveId,
      params.fixtureId
    );

    if (!status) {
      // Distinguish valid unstarted simulation from missing/invalid resource
      const sim = await worldRepository.loadMatchSimulation(params.saveId, params.fixtureId);
      if (sim) {
        return NextResponse.json({
          status: 'NOT_STARTED',
          careerId: params.saveId,
          fixtureId: params.fixtureId,
          stageResults: null,
        });
      }
      return NextResponse.json({ status: 'NOT_FOUND' }, { status: 404 });
    }

    let stageResults: any = null;
    try {
      if (status.payloadJson) {
        stageResults = JSON.parse(status.payloadJson)?.stageData ?? null;
      }
    } catch {
      stageResults = null;
    }

    return NextResponse.json({
      ...status,
      stageResults,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to get post-match status' },
      { status: 500 }
    );
  }
}
