process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { prisma, worldRepository } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { DashboardService } from '../src/server/services/dashboard.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { MatchSimulationService } from '../src/server/services/match-simulation.service.ts';
import { InteractiveMatchService } from '../src/server/services/interactive-match.service.ts';
import { PostMatchProcessingService } from '../src/server/services/post-match-processing.service.ts';
import { WorldDataLoader } from '../src/server/engine/world-loader.ts';

const BASELINE_CORE_HASH = '23117384fd8f688d12a3e5b4ec25cdf7c9f7e2144df30aa6e4ab6bdedcbee73b';
const BASELINE_SAVE_COUNT = 219;

function getCoreDbDiagnostics() {
  const repoRoot = findRepoRoot();
  const coreDbPath = path.resolve(repoRoot, 'data/fbm_core.db');
  const buf = fs.readFileSync(coreDbPath);
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(coreDbPath, { readOnly: true });
  const saves = db.prepare('SELECT count(*) as count FROM save_games').get();
  db.close();
  return { hash, saveCount: Number(saves.count) };
}

test('S9.2: Human-Controlled Calendar & Match Lifecycle Regression Suite', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  const initial = getCoreDbDiagnostics();
  assert.strictEqual(initial.hash, BASELINE_CORE_HASH);
  assert.strictEqual(initial.saveCount, BASELINE_SAVE_COUNT);

  t.after(async () => {
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }
    const final = getCoreDbDiagnostics();
    assert.strictEqual(final.hash, BASELINE_CORE_HASH);
    assert.strictEqual(final.saveCount, BASELINE_SAVE_COUNT);
  });

  await t.test('A-D. Human matchday stops advanceDay & advanceToNextMatch, preserves AI fixtures & daily ticks, enforces concurrency', async () => {
    // Pick Paris FC (10004) in Ligue 1 (FR1), which has round 1 on 2024-08-17
    const init = await CareerService.createCareer({
      managerName: 'S9.2 Tester',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: '10004',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    let dash = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dash.progression.status, 'READY_TO_ADVANCE');
    assert.strictEqual(dash.progression.canAdvance, true);
    assert.ok(dash.nextFixture, 'Expected upcoming fixture');
    const firstFixtureId = dash.nextFixture!.id;

    // 1. Advance 1 day onto matchday (2024-08-16 -> 2024-08-17)
    const adv1 = await CareerService.advanceCareerDay(saveId, dash.version, {
      mode: 'DAY',
      humanMatchPolicy: 'SKIP_HUMAN_FIXTURES',
    });
    assert.strictEqual(adv1.daysAdvanced, 1);
    assert.strictEqual(adv1.stoppedForHumanMatchday, true);
    assert.strictEqual(adv1.progression.status, 'MATCH_PREPARATION_REQUIRED');
    assert.strictEqual(adv1.progression.canAdvance, false);
    assert.strictEqual(adv1.progression.fixtureId, firstFixtureId);

    // 2. Verify human fixture is STILL SCHEDULED with unset score, while AI fixtures on 2024-08-17 simulated
    const { world: w1, version: v1 } = await CareerService.loadCareerWorld(saveId);
    const humanFix = w1.fixtures.find((f) => f.id === firstFixtureId)!;
    assert.strictEqual(humanFix.status, 'SCHEDULED');
    assert.strictEqual(humanFix.homeScore ?? null, null);
    assert.strictEqual(humanFix.awayScore ?? null, null);

    const sameDayAiCompleted = w1.fixtures.filter(
      (f) =>
        f.id !== firstFixtureId &&
        !w1.isHumanControlled(f.homeClubId) &&
        !w1.isHumanControlled(f.awayClubId) &&
        String(f.scheduledDate).slice(0, 10) === '2024-08-17' &&
        f.status === 'COMPLETED'
    );
    assert.ok(sameDayAiCompleted.length > 0, 'AI fixtures on the same matchday must still complete');

    // 3. Attempting to advance again while human match is due MUST stop with 0 daysAdvanced and NOT mutate version or finances
    const cashBeforeRetry = w1.transferMarket.finances.getFinances('10004')?.balanceEur;
    const advBlocked = await CareerService.advanceCareerDay(saveId, v1, {
      mode: 'DAY',
      humanMatchPolicy: 'SKIP_HUMAN_FIXTURES',
    });
    assert.strictEqual(advBlocked.daysAdvanced, 0);
    assert.strictEqual(advBlocked.version, v1);
    assert.strictEqual(advBlocked.progression.status, 'MATCH_PREPARATION_REQUIRED');
    const { world: w1After } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(
      w1After.transferMarket.finances.getFinances('10004')?.balanceEur,
      cashBeforeRetry,
      'Paused matchday retry must not duplicate daily financial ticks'
    );

    // 4. Stale expectedVersion must throw ConcurrencyConflict
    await assert.rejects(
      () => CareerService.advanceCareerDay(saveId, v1 - 1, { mode: 'DAY', humanMatchPolicy: 'SKIP_HUMAN_FIXTURES' }),
      /ConcurrencyConflict/
    );

    // 5. Prepare match -> progression becomes MATCHDAY_READY
    const avail = await MatchdayService.getSquadAvailability(saveId, firstFixtureId);
    const prep = await MatchdayService.getPreparation(saveId, firstFixtureId);
    const eligible = avail.players.filter((p) => p.isEligibleForSelection);
    const gk = eligible.find((p) => p.primaryPosition === 'GK')!;
    const outfield = eligible.filter((p) => p.primaryPosition !== 'GK');
    const chosen = [gk.id, ...outfield.slice(0, 10).map((p) => p.id)];
    const starters = prep.startingXI.map((slot, idx) => ({
      slotId: slot.slotId,
      playerId: chosen[idx],
      assignedPosition: slot.assignedPosition,
      role: slot.role,
    }));
    const savedPrep = await MatchdayService.savePreparation(saveId, firstFixtureId, {
      formationId: prep.formationId,
      starters,
      substitutePlayerIds: outfield.slice(10, 17).map((p) => p.id),
      captainId: starters[0].playerId,
      viceCaptainId: starters[1].playerId,
      teamInstructions: prep.teamInstructions,
      expectedVersion: prep.version,
    });
    await MatchdayService.markPreparationReady(saveId, firstFixtureId, savedPrep.version);

    dash = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dash.progression.status, 'MATCHDAY_READY');
    assert.strictEqual(dash.progression.canAdvance, false);

    // 6. Explicitly simulate match -> POST_MATCH_PENDING blocks calendar advance
    await MatchSimulationService.simulateMatch(saveId, firstFixtureId);
    dash = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dash.progression.status, 'POST_MATCH_PENDING');
    assert.strictEqual(dash.progression.canAdvance, false);
    await assert.rejects(
      () => CareerService.advanceCareerDay(saveId, dash.version, { mode: 'DAY' }),
      /PostMatchProcessingPending/
    );

    // 7. Complete post-match processing -> READY_TO_ADVANCE
    await PostMatchProcessingService.processPostMatch(saveId, firstFixtureId);
    dash = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dash.progression.status, 'READY_TO_ADVANCE');
    assert.strictEqual(dash.progression.canAdvance, true);

    // 8. Advance to Next Match (mode: 'NEXT_MATCH') stops on Round 2 human fixture without simulating it
    const secondFixtureId = dash.nextFixture!.id;
    assert.notStrictEqual(secondFixtureId, firstFixtureId);
    const advNext = await CareerService.advanceCareerDay(saveId, dash.version, { mode: 'NEXT_MATCH' });
    assert.ok(advNext.daysAdvanced >= 1);
    assert.strictEqual(advNext.stoppedForHumanMatchday, true);
    assert.strictEqual(advNext.progression.fixtureId, secondFixtureId);
    assert.strictEqual(advNext.progression.status, 'MATCH_PREPARATION_REQUIRED');

    const { world: w2 } = await CareerService.loadCareerWorld(saveId);
    const secondFix = w2.fixtures.find((f) => f.id === secondFixtureId)!;
    assert.strictEqual(secondFix.status, 'SCHEDULED');

    // 9. Active interactive match session blocks advanceCareerDay
    const avail2 = await MatchdayService.getSquadAvailability(saveId, secondFixtureId);
    const prep2 = await MatchdayService.getPreparation(saveId, secondFixtureId);
    const elig2 = avail2.players.filter((p) => p.isEligibleForSelection);
    const gk2 = elig2.find((p) => p.primaryPosition === 'GK')!;
    const out2 = elig2.filter((p) => p.primaryPosition !== 'GK');
    const chosen2 = [gk2.id, ...out2.slice(0, 10).map((p) => p.id)];
    const starters2 = prep2.startingXI.map((slot, idx) => ({
      slotId: slot.slotId,
      playerId: chosen2[idx],
      assignedPosition: slot.assignedPosition,
      role: slot.role,
    }));
    const savedPrep2 = await MatchdayService.savePreparation(saveId, secondFixtureId, {
      formationId: prep2.formationId,
      starters: starters2,
      substitutePlayerIds: out2.slice(10, 17).map((p) => p.id),
      captainId: starters2[0].playerId,
      viceCaptainId: starters2[1].playerId,
      teamInstructions: prep2.teamInstructions,
      expectedVersion: prep2.version,
    });
    await MatchdayService.markPreparationReady(saveId, secondFixtureId, savedPrep2.version);
    await InteractiveMatchService.startOrResumeSession(saveId, secondFixtureId);

    const dashActive = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dashActive.progression.status, 'MATCH_IN_PROGRESS');
    assert.strictEqual(dashActive.progression.canAdvance, false);
    await assert.rejects(
      () => CareerService.advanceCareerDay(saveId, dashActive.version),
      /ActiveMatchSessionPending/
    );
  });

  await t.test('E. Autonomous simulation determinism is preserved with default advanceDay()', async () => {
    const wA = await WorldDataLoader.createFreshWorld(1337);
    const wB = await WorldDataLoader.createFreshWorld(1337);
    for (let d = 0; d < 5; d++) {
      await wA.advanceDay();
      await wB.advanceDay();
    }
    const completedA = wA.fixtures.filter((f) => f.status === 'COMPLETED').map((f) => `${f.id}:${f.homeScore}-${f.awayScore}`);
    const completedB = wB.fixtures.filter((f) => f.status === 'COMPLETED').map((f) => `${f.id}:${f.homeScore}-${f.awayScore}`);
    assert.deepStrictEqual(completedA, completedB);
    assert.strictEqual(completedA.length > 0, true);
  });

  await t.test('F. Edge Cases: overdue, postponed, club switch, unemployed/retired, no fixtures, invalid mode, concurrent advance', async () => {
    const init = await CareerService.createCareer({
      managerName: 'Edge Tester',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: '10004',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    // 1. Invalid progression mode
    await assert.rejects(
      () => CareerService.advanceCareerDay(saveId, undefined, { mode: 'INVALID' as any }),
      /InvalidProgressionMode/
    );

    // 2. Multiple due/overdue fixtures sorted chronologically & postponed fixture date respected
    const { world: w, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanFixs = w.fixtures.filter(
      (f) => f.status === 'SCHEDULED' && (w.isHumanControlled(f.homeClubId) || w.isHumanControlled(f.awayClubId))
    );
    assert.ok(humanFixs.length >= 2);
    // Make second fixture overdue (2024-08-15) and first fixture postponed to 2024-08-25
    humanFixs[0].scheduledDate = '2024-08-25';
    humanFixs[1].scheduledDate = '2024-08-15';
    const { version: v2 } = await CareerService.saveCareerWorld(saveId, w, metadata, version);

    const dueRes = await CareerService.advanceCareerDay(saveId, v2);
    assert.strictEqual(dueRes.daysAdvanced, 0);
    assert.strictEqual(dueRes.stoppedForHumanMatchday, true);
    assert.strictEqual(dueRes.progression.fixtureId, humanFixs[1].id, 'Overdue fixture must be prioritized chronologically');

    // 3. No remaining fixtures -> NO_UPCOMING_FIXTURE, NEXT_MATCH rejects, DAY advances
    const { world: wNoFix, metadata: mNoFix, version: vNoFix } = await CareerService.loadCareerWorld(saveId);
    for (const f of wNoFix.fixtures) {
      if (wNoFix.isHumanControlled(f.homeClubId) || wNoFix.isHumanControlled(f.awayClubId)) {
        f.status = 'COMPLETED';
        f.homeScore = 1;
        f.awayScore = 0;
      }
    }
    const { version: v3 } = await CareerService.saveCareerWorld(saveId, wNoFix, mNoFix, vNoFix);
    const dashNoFix = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dashNoFix.progression.status, 'NO_UPCOMING_FIXTURE');
    assert.strictEqual(dashNoFix.progression.canAdvance, true);
    await assert.rejects(
      () => CareerService.advanceCareerDay(saveId, v3, { mode: 'NEXT_MATCH' }),
      /NoUpcomingFixture/
    );
    const advDayNoFix = await CareerService.advanceCareerDay(saveId, v3, { mode: 'DAY' });
    assert.strictEqual(advDayNoFix.daysAdvanced, 1);

    // 4. Concurrent advanceCareerDay calls serialize cleanly (with safe default policy)
    const [c1, c2] = await Promise.all([
      CareerService.advanceCareerDay(saveId),
      CareerService.advanceCareerDay(saveId),
    ]);
    assert.strictEqual(c1.success, true);
    assert.strictEqual(c2.success, true);
    assert.notStrictEqual(c1.currentDate, c2.currentDate, 'Concurrent safe advances must serialize across distinct dates');

    // 5. Human club switch follows newly controlled club
    const { world: wSw, metadata: mSw, version: vSw } = await CareerService.loadCareerWorld(saveId);
    const otherClub = wSw.clubs.find((c) => c.id !== '10004' && wSw.fixtures.some((f) => f.status === 'SCHEDULED' && (f.homeClubId === c.id || f.awayClubId === c.id)))!;
    wSw.setHumanControlled('10004', false);
    wSw.setHumanControlled(otherClub.id, true);
    if (wSw.careerState) wSw.careerState.humanManager.currentClubId = otherClub.id;
    mSw.clubId = otherClub.id;
    await CareerService.saveCareerWorld(saveId, wSw, mSw, vSw);
    const dashSw = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dashSw.club?.id, otherClub.id);
    assert.ok(dashSw.progression.permittedActions.includes('ADVANCE_TO_MATCH'));

    // 6. Unemployed manager advances without human fixture block; Retired manager is blocked
    const { world: wUn, metadata: mUn, version: vUn } = await CareerService.loadCareerWorld(saveId);
    wUn.setHumanControlled(otherClub.id, false);
    if (wUn.careerState) {
      wUn.careerState.humanManager.employmentStatus = 'UNEMPLOYED';
      wUn.careerState.humanManager.currentClubId = null;
    }
    mUn.clubId = null;
    const { version: v5 } = await CareerService.saveCareerWorld(saveId, wUn, mUn, vUn);
    const advUn = await CareerService.advanceCareerDay(saveId, v5, { mode: 'DAY' });
    assert.strictEqual(advUn.daysAdvanced, 1);
    assert.ok(advUn.progression.permittedActions.includes('OPEN_JOB_CENTRE'));

    const { world: wRet, metadata: mRet, version: vRet } = await CareerService.loadCareerWorld(saveId);
    if (wRet.careerState) {
      wRet.careerState.humanManager.employmentStatus = 'RETIRED';
    }
    const { version: v6 } = await CareerService.saveCareerWorld(saveId, wRet, mRet, vRet);
    const dashRet = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dashRet.progression.status, 'RETIRED');
    assert.strictEqual(dashRet.progression.canAdvance, false);
    await assert.rejects(
      () => CareerService.advanceCareerDay(saveId, v6, { mode: 'DAY' }),
      /ManagerRetired/
    );
  });
});
