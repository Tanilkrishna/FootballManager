process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { prisma, worldRepository } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { DashboardService } from '../src/server/services/dashboard.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { MatchSimulationService } from '../src/server/services/match-simulation.service.ts';
import { PostMatchProcessingService } from '../src/server/services/post-match-processing.service.ts';

test('STAGE 5 — Post-Match Navigation & Lifecycle Consistency Enforcement', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  t.after(async () => {
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }
  });

  await t.test('1. Backend Lifecycle Guard: Dashboard & Advance-Day block progression until post-match processing is COMPLETED', async () => {
    const sched = await prisma.fixture.findFirst({
      where: {
        status: 'SCHEDULED',
        competition: { format: 'LEAGUE', active: true },
      },
      select: { homeClubId: true },
    });
    assert.ok(sched, 'Need a scheduled league fixture in test DB');

    const created = await CareerService.createCareer({
      managerName: 'Gate Guard Manager',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: sched.homeClubId,
    });
    const saveId = created.saveId;
    createdSaveIds.push(saveId);

    // Before simulation: no pending post-match fixture
    const dashBefore = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dashBefore.pendingPostMatchFixtureId, null, 'Unplayed career must have no pending post-match fixture');

    // Prepare and simulate next fixture
    const nextCtx = await MatchdayService.getNextFixtureContext(saveId);
    assert.ok(nextCtx.hasFixture && nextCtx.fixture);
    const fixtureId = nextCtx.fixture.id;

    const prep = await MatchdayService.getPreparation(saveId, fixtureId);

    // Ensure selected players are registered for the competition (test DB baseline)
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const fixObj = world.fixtures.find((f) => f.id === fixtureId)!;
    const clubPlayers = world.players.filter((p) => p.clubId === sched.homeClubId);
    const reg = world.transferMarket.registrations.autoRegisterSquad(
      fixObj.competitionId,
      world.currentSeason,
      sched.homeClubId,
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
    await MatchSimulationService.simulateMatch(saveId, fixtureId);

    // Immediately after simulation (post-match pending):
    const dashPending = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(
      dashPending.pendingPostMatchFixtureId,
      fixtureId,
      'Dashboard must report pendingPostMatchFixtureId while post-match is incomplete'
    );

    // CareerService.advanceCareerDay must reject
    await assert.rejects(
      () => CareerService.advanceCareerDay(saveId),
      /PostMatchProcessingPending/
    );

    // Simulate a post-match failure, then verify guard still blocks
    await assert.rejects(
      () =>
        PostMatchProcessingService.processPostMatch(saveId, fixtureId, {
          customSteps: [
            async () => {
              throw new Error('InjectedFailure');
            },
          ],
        }),
      /InjectedFailure/
    );

    const dashFailed = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(
      dashFailed.pendingPostMatchFixtureId,
      fixtureId,
      'Dashboard must still report pendingPostMatchFixtureId when post-match status is FAILED'
    );

    await assert.rejects(
      () => CareerService.advanceCareerDay(saveId),
      /PostMatchProcessingPending/
    );

    // Retry and complete post-match processing
    const pmResult = await PostMatchProcessingService.processPostMatch(saveId, fixtureId);
    assert.strictEqual(pmResult.record.status, 'COMPLETED');

    // Duplicate post-match request is idempotent
    const dupResult = await PostMatchProcessingService.processPostMatch(saveId, fixtureId);
    assert.strictEqual(dupResult.alreadyCompleted, true);

    // Now Dashboard clears pending flag and advance-day succeeds
    const dashAfter = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dashAfter.pendingPostMatchFixtureId, null, 'Pending flag must clear after COMPLETED');

    const advOk = await CareerService.advanceCareerDay(saveId);
    assert.strictEqual(advOk.success, true, 'advanceCareerDay must succeed after post-match completes');
  });

  await t.test('2. Frontend Navigation Gate: live/page.tsx gates both header links and bottom CTA only when simulated & incomplete', () => {
    const repoRoot = findRepoRoot();
    const livePagePath = path.resolve(
      repoRoot,
      'apps/web/src/app/career/[saveId]/matchday/[fixtureId]/live/page.tsx'
    );
    const src = fs.readFileSync(livePagePath, 'utf8');

    assert.ok(
      src.includes("const isPostMatchGateActive = Boolean(matchData) && postMatchStatus !== 'COMPLETED';"),
      'live/page.tsx must gate only when matchData is present and postMatchStatus !== COMPLETED'
    );
    assert.ok(
      src.includes('{isPostMatchGateActive ? (') && src.includes('Tactical Briefing'),
      'Top-left Tactical Briefing link must be gated by isPostMatchGateActive'
    );
    assert.ok(
      src.includes('title="Complete post-match processing before returning to Dashboard"'),
      'Top-right Dashboard link must be disabled when isPostMatchGateActive is true'
    );
    assert.ok(
      src.includes("window.addEventListener('beforeunload', handleBeforeUnload)"),
      'live/page.tsx must register beforeunload guard while post-match processing is incomplete'
    );
  });

  await t.test('3. Independent Career Isolation & Concurrent Lifecycle Guard: Pending post-match in Career A does not block Career B', async () => {
    const sched = await prisma.fixture.findFirst({
      where: {
        status: 'SCHEDULED',
        competition: { format: 'LEAGUE', active: true },
      },
      select: { homeClubId: true },
    });
    assert.ok(sched);

    const careerA = await CareerService.createCareer({
      managerName: 'Isolation Manager A',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: sched.homeClubId,
    });
    const careerB = await CareerService.createCareer({
      managerName: 'Isolation Manager B',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: sched.homeClubId,
    });
    createdSaveIds.push(careerA.saveId, careerB.saveId);

    const nextA = await MatchdayService.getNextFixtureContext(careerA.saveId);
    const fixA = nextA.fixture!.id;
    const prepA = await MatchdayService.getPreparation(careerA.saveId, fixA);

    const { world, metadata, version } = await CareerService.loadCareerWorld(careerA.saveId);
    const fixObj = world.fixtures.find((f) => f.id === fixA)!;
    const clubPlayers = world.players.filter((p) => p.clubId === sched.homeClubId);
    const reg = world.transferMarket.registrations.autoRegisterSquad(
      fixObj.competitionId,
      world.currentSeason,
      sched.homeClubId,
      clubPlayers
    );
    for (const s of prepA.startingXI) {
      if (s.playerId && !reg.registeredPlayerIds.includes(s.playerId) && !reg.under21PlayerIds.includes(s.playerId)) {
        reg.registeredPlayerIds.push(s.playerId);
      }
    }
    for (const subId of prepA.substitutePlayerIds) {
      if (!reg.registeredPlayerIds.includes(subId) && !reg.under21PlayerIds.includes(subId)) {
        reg.registeredPlayerIds.push(subId);
      }
    }
    await CareerService.saveCareerWorld(careerA.saveId, world, metadata, version);
    await MatchdayService.markPreparationReady(careerA.saveId, fixA, prepA.version);
    await MatchSimulationService.simulateMatch(careerA.saveId, fixA);

    // Career A is blocked, Career B is unaffected and advances cleanly
    await assert.rejects(() => CareerService.advanceCareerDay(careerA.saveId), /PostMatchProcessingPending/);
    const advB = await CareerService.advanceCareerDay(careerB.saveId);
    assert.strictEqual(advB.success, true, 'Independent Career B must advance even when Career A has pending post-match');
  });
});
