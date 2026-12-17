process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTestDatabase } from '@fbm/db/testing';
import { prisma, worldRepository, ConcurrencyConflictError } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { DashboardService } from '../src/server/services/dashboard.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { MatchSimulationService } from '../src/server/services/match-simulation.service.ts';
import { InteractiveMatchService } from '../src/server/services/interactive-match.service.ts';
import { PostMatchProcessingService } from '../src/server/services/post-match-processing.service.ts';

async function prepareReadyMatch(saveId: string, clubId: string, fixtureId: string) {
  const prep = await MatchdayService.getPreparation(saveId, fixtureId);
  const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
  const fixObj = world.fixtures.find((f) => f.id === fixtureId)!;
  const clubPlayers = world.players.filter((p) => p.clubId === clubId);
  const reg = world.transferMarket.registrations.autoRegisterSquad(
    fixObj.competitionId,
    world.currentSeason,
    clubId,
    clubPlayers
  );
  for (const s of prep.startingXI) {
    if (s.playerId && !reg.registeredPlayerIds.includes(s.playerId) && !reg.under21PlayerIds.includes(s.playerId)) {
      reg.registeredPlayerIds.push(s.playerId);
    }
  }
  for (const subId of prep.substitutePlayerIds) {
    if (!reg.registeredPlayerIds.includes(subId) && !reg.under21PlayerIds.includes(subId)) {
      reg.registeredPlayerIds.push(subId);
    }
  }
  await CareerService.saveCareerWorld(saveId, world, metadata, version);
  await MatchdayService.markPreparationReady(saveId, fixtureId, prep.version);
}

test('PHASE 6 — Interactive Matchday Integration, Concurrency & Atomic Finalization', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  t.after(async () => {
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSessions(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }
  });

  await t.test('1. Full Interactive Lifecycle: Start -> Advance -> Half-Time -> Tactics & Sub -> Complete -> Post-Match -> Advance Day', async () => {
    const sched = await prisma.fixture.findFirst({
      where: { status: 'SCHEDULED', competition: { format: 'LEAGUE', active: true } },
      select: { homeClubId: true },
    });
    assert.ok(sched);

    const created = await CareerService.createCareer({
      managerName: 'Phase 6 Manager',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: sched.homeClubId,
    });
    const saveId = created.saveId;
    createdSaveIds.push(saveId);

    const nextCtx = await MatchdayService.getNextFixtureContext(saveId);
    const fixtureId = nextCtx.fixture!.id;
    await prepareReadyMatch(saveId, sched.homeClubId, fixtureId);

    // Read-only inspect before start must not create session
    const before = await InteractiveMatchService.inspectSession(saveId, fixtureId);
    assert.strictEqual(before.exists, false);
    assert.strictEqual(before.status, 'NOT_STARTED');

    // Start interactive session
    const started = await InteractiveMatchService.startOrResumeSession(saveId, fixtureId);
    assert.strictEqual(started.exists, true);
    assert.strictEqual(started.status, 'IN_PROGRESS');
    assert.strictEqual(started.sessionVersion, 1);

    // Mutual exclusion: Batch Instant Result & Advance-Day must be blocked while session is IN_PROGRESS
    await assert.rejects(
      () => MatchSimulationService.simulateMatch(saveId, fixtureId),
      /ActiveInteractiveSessionConflict/
    );
    await assert.rejects(
      () => CareerService.advanceCareerDay(saveId),
      /ActiveMatchSessionPending/
    );
    const dashActive = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dashActive.activeMatchSessionFixtureId, fixtureId);

    // Advance 10 minutes + idempotent retry with same requestId
    const adv1 = await InteractiveMatchService.advanceSession(saveId, fixtureId, 10, started.sessionVersion, 'req-adv-1');
    assert.strictEqual(adv1.snapshot?.minute, 10);
    assert.strictEqual(adv1.sessionVersion, 2);

    const adv1Retry = await InteractiveMatchService.advanceSession(saveId, fixtureId, 10, started.sessionVersion, 'req-adv-1');
    assert.strictEqual(adv1Retry.sessionVersion, 2, 'Duplicate requestId must return cached response');

    // Stale version rejected
    await assert.rejects(
      () => InteractiveMatchService.advanceSession(saveId, fixtureId, 2, 1),
      (err: unknown) => err instanceof ConcurrencyConflictError || String((err as Error)?.message).includes('SessionVersionConflict')
    );

    // Skip to Half-Time
    const ht = await InteractiveMatchService.skipToHalfTime(saveId, fixtureId, adv1.sessionVersion);
    assert.strictEqual(ht.snapshot?.phase, 'HALF_TIME');
    assert.strictEqual(ht.snapshot?.isPausedAtBreak, true);

    // Refresh recovery via inspectSession
    const recovered = await InteractiveMatchService.inspectSession(saveId, fixtureId);
    assert.strictEqual(recovered.snapshot?.phase, 'HALF_TIME');
    assert.strictEqual(recovered.sessionVersion, ht.sessionVersion);

    // Live tactical change + half-time substitution
    const tacRes = await InteractiveMatchService.applyTactics(
      saveId,
      fixtureId,
      { mentality: 'ATTACKING', pressingIntensity: 'HIGH' },
      ht.sessionVersion
    );
    const tacClub = tacRes.snapshot!.homeClub.id === sched.homeClubId ? tacRes.snapshot!.homeClub : tacRes.snapshot!.awayClub;
    assert.strictEqual(tacClub.tactics.mentality, 'ATTACKING');

    const humanClub = tacRes.snapshot!.homeClub.id === sched.homeClubId ? tacRes.snapshot!.homeClub : tacRes.snapshot!.awayClub;
    const outP = humanClub.activePlayers.find((p) => p.primaryPosition !== 'GK')!;
    const inP = humanClub.benchPlayers.find((p) => p.primaryPosition !== 'GK')!;
    const subRes = await InteractiveMatchService.applySubstitutions(
      saveId,
      fixtureId,
      [{ playerOutId: outP.id, playerInId: inP.id }],
      tacRes.sessionVersion
    );

    // Continue from Half-Time and Complete to Full-Time
    const contRes = await InteractiveMatchService.continueFromBreak(saveId, fixtureId, subRes.sessionVersion);
    assert.strictEqual(contRes.snapshot?.phase, 'SECOND_HALF');

    const compRes = await InteractiveMatchService.completeMatch(saveId, fixtureId, contRes.sessionVersion);
    assert.strictEqual(compRes.status, 'COMPLETED');
    assert.ok(compRes.completedResult);

    // Stage 5 post-match gate must still block advanceCareerDay until post-match completes
    await assert.rejects(() => CareerService.advanceCareerDay(saveId), /PostMatchProcessingPending/);

    const pmRes = await PostMatchProcessingService.processPostMatch(saveId, fixtureId);
    assert.strictEqual(pmRes.record.status, 'COMPLETED');

    // Now advanceCareerDay succeeds
    const advDay = await CareerService.advanceCareerDay(saveId);
    assert.strictEqual(advDay.success, true);

    // Calling startOrResumeSession on an already completed fixture returns COMPLETED idempotently (never resets/rerolls)
    const restarted = await InteractiveMatchService.startOrResumeSession(saveId, fixtureId);
    assert.strictEqual(restarted.status, 'COMPLETED');
    assert.strictEqual(restarted.sessionVersion, compRes.sessionVersion);
  });
});
