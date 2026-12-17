import { NextResponse } from 'next/server';
import { InteractiveMatchService } from '@/server/services/interactive-match.service';

export async function handleSessionError(
  error: any,
  saveId: string,
  fixtureId: string
) {
  const msg = String(error?.message || 'Interactive match session error');
  let status = 500;

  if (
    msg.includes('FixtureNotFound') ||
    msg.includes('MatchSessionNotFound') ||
    msg.includes('not found')
  ) {
    status = 404;
  } else if (
    msg.includes('UnauthorizedFixture') ||
    msg.includes('UnauthorizedClub')
  ) {
    status = 403;
  } else if (
    error?.name === 'ConcurrencyConflictError' ||
    msg.includes('SessionVersionConflict') ||
    msg.includes('SessionFinalizationConflict') ||
    msg.includes('FixtureAlreadySimulated') ||
    msg.includes('FixtureAlreadyCompleted') ||
    msg.includes('BatchSimulationInProgress') ||
    msg.includes('MatchSessionNotActive') ||
    msg.includes('DuplicateRequestIdPayloadMismatch') ||
    msg.includes('ConcurrencyConflict')
  ) {
    status = 409;
  } else if (
    msg.includes('PreMatchPreparationNotReady') ||
    msg.includes('InvalidFixtureStatus') ||
    msg.includes('InvalidLineupState') ||
    msg.includes('InvalidPhase') ||
    msg.includes('InvalidContinuePhase') ||
    msg.includes('InvalidAdvanceCount') ||
    msg.includes('SessionPausedAtBreak') ||
    msg.includes('MatchAlreadyEnded') ||
    msg.includes('InvalidSubstitution') ||
    msg.includes('SubstitutionLimitExceeded') ||
    msg.includes('StoppageWindowLimitExceeded') ||
    msg.includes('DuplicateSubstitution') ||
    msg.includes('IllegalReEntry') ||
    msg.includes('InvalidPlayerOut') ||
    msg.includes('InvalidPlayerIn') ||
    msg.includes('GoalkeeperRequired')
  ) {
    status = 400;
  }

  let authoritativeSession = undefined;
  if (status === 409) {
    try {
      authoritativeSession = await InteractiveMatchService.inspectSession(saveId, fixtureId);
    } catch {
      // Safe fallback
    }
  }

  return NextResponse.json(
    {
      error: msg,
      authoritativeSession,
    },
    { status }
  );
}
