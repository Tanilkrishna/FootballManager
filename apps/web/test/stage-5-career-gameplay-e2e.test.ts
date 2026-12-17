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
import { prisma, worldRepository, ConcurrencyConflictError } from '../src/server/db/client.ts';
import { ClubService } from '../src/server/services/club.service.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { DashboardService } from '../src/server/services/dashboard.service.ts';
import { SquadService } from '../src/server/services/squad.service.ts';
import { TacticsService } from '../src/server/services/tactics.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { MatchSimulationService } from '../src/server/services/match-simulation.service.ts';
import { PostMatchProcessingService } from '../src/server/services/post-match-processing.service.ts';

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
  const integrity = db.prepare('PRAGMA integrity_check').all();
  const fkCheck = db.prepare('PRAGMA foreign_key_check').all();
  db.close();

  return {
    hash,
    saveCount: Number(saves.count),
    integrity: integrity[0]?.integrity_check,
    fkViolations: fkCheck.length,
  };
}

test('STAGE 5: Complete Career Gameplay & Application Integration End-to-End Suite', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  const initialDiagnostics = getCoreDbDiagnostics();
  assert.strictEqual(initialDiagnostics.hash, BASELINE_CORE_HASH, 'Initial core DB hash must match baseline');
  assert.strictEqual(initialDiagnostics.saveCount, BASELINE_SAVE_COUNT, 'Initial core DB save count must be 219');
  assert.strictEqual(initialDiagnostics.integrity, 'ok');
  assert.strictEqual(initialDiagnostics.fkViolations, 0);

  t.after(async () => {
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }

    const finalDiagnostics = getCoreDbDiagnostics();
    assert.strictEqual(finalDiagnostics.hash, BASELINE_CORE_HASH, 'Final core DB hash must match baseline');
    assert.strictEqual(finalDiagnostics.saveCount, BASELINE_SAVE_COUNT, 'Final core DB save count must be 219');
  });

  // =========================================================================
  // 1. Full 26-step Playable Career Workflow with Real Database Clubs & Players
  // =========================================================================
  await t.test('1. End-to-End Career Loop: Browse -> Create -> Dashboard -> Squad -> Tactics -> Matchday -> Simulate -> Post-Match -> Advance -> Reload -> Next Fixture', async () => {
    // 1-3. Browse clubs and inspect club details
    const clubList = await ClubService.listClubs({ sortBy: 'reputation', sortOrder: 'desc', limit: 10, page: 1 });
    assert.ok(clubList.clubs.length >= 2, 'Core DB must provide real clubs');

    // Pick a real club in an active LEAGUE competition that has >= 2 SCHEDULED fixtures in the core DB
    const multiSched = await prisma.fixture.groupBy({
      by: ['homeClubId'],
      where: {
        status: 'SCHEDULED',
        competition: { format: 'LEAGUE', active: true },
      },
      _count: { id: true },
      having: { id: { _count: { gte: 2 } } },
    });
    const fallbackSched = multiSched.length > 0
      ? { homeClubId: multiSched[0].homeClubId }
      : await prisma.fixture.findFirst({
          where: {
            status: 'SCHEDULED',
            competition: { format: 'LEAGUE', active: true },
          },
          select: { homeClubId: true },
        });
    assert.ok(fallbackSched, 'Core DB must have SCHEDULED fixtures');
    const chosenClub = clubList.clubs.find(c => c.id === fallbackSched!.homeClubId) ?? {
      id: fallbackSched!.homeClubId,
      name: fallbackSched!.homeClubId,
    };
    const secondClub = clubList.clubs.find(c => c.id !== chosenClub.id) ?? clubList.clubs[1];
    const clubDetails = await ClubService.getClubDetails(chosenClub.id);
    assert.ok(clubDetails, 'Club details must be retrievable');
    assert.strictEqual(clubDetails!.club.id, chosenClub.id);

    // 4-5. Create manager and start career
    const careerInit = await CareerService.createCareer({
      clubId: chosenClub.id,
      managerName: 'Stage 5 Manager',
      nationality: 'GBR',
      tacticalPhilosophy: 'GEGENPRESS',
    });
    createdSaveIds.push(careerInit.saveId);
    const saveId = careerInit.saveId;

    assert.strictEqual(careerInit.club.id, chosenClub.id);
    assert.strictEqual(careerInit.manager.name, 'Stage 5 Manager');

    // Verify career appears in listCareers()
    const careers = await CareerService.listCareers();
    assert.ok(careers.some(c => c.id === saveId), 'New career must appear in career list');

    // 6. Load Career Dashboard
    const dash1 = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dash1.club?.id, chosenClub.id);
    assert.strictEqual(dash1.manager.name, 'Stage 5 Manager');
    assert.ok(dash1.standings.length >= 2, 'Dashboard must include competition standings');
    assert.ok(dash1.nextFixture, 'Dashboard must identify next fixture');
    assert.ok(dash1.squadCondition.totalPlayers >= 11, 'Dashboard must summarize real squad condition');

    // 7. Inspect Squad & Player Profile
    const squad = await SquadService.getSquadOverview(saveId);
    assert.ok(squad.players.length >= 11, 'Squad must contain players');
    const firstPlayerProfile = await SquadService.getPlayerProfile(saveId, squad.players[0].id);
    assert.strictEqual(firstPlayerProfile.id, squad.players[0].id);
    assert.ok(firstPlayerProfile.attributes, 'Player profile must include detailed attributes');

    // 8-10. Configure Formation, Lineup & Save Tactics
    const initialTactics = await TacticsService.getTactics(saveId);
    assert.strictEqual(initialTactics.starters.length, 11, 'Initial tactics must have 11 starters');

    const updatedTactics = await TacticsService.updateTactics(saveId, {
      formation: '4-2-3-1',
      mentality: 'ATTACKING',
      pressingIntensity: 'HIGH',
      expectedVersion: initialTactics.version,
    });
    assert.strictEqual(updatedTactics.formation, '4-2-3-1');
    assert.strictEqual(updatedTactics.tactics.mentality, 'ATTACKING');

    // 11-14. Open Next Matchday, Opponent Report, Availability, Validate & Mark Ready
    const nextMatchday = await MatchdayService.getNextFixtureContext(saveId);
    assert.ok(nextMatchday.fixture, 'Next matchday fixture must exist');
    const fixtureId = nextMatchday.fixture!.id;

    const oppReport = await MatchdayService.getOpponentReport(saveId, fixtureId);
    assert.ok(oppReport.opponentClubId, 'Opponent report must reference opponent club');

    const availability = await MatchdayService.getSquadAvailability(saveId, fixtureId);
    assert.ok(availability.summary.availableCount >= 11, 'Club must have >= 11 available players');

    const prep = await MatchdayService.getPreparation(saveId, fixtureId);
    assert.strictEqual(prep.formationId, '4-2-3-1', 'Match preparation must inherit saved tactics formation');

    // Unprepared simulation must be rejected before READY
    await assert.rejects(
      () => MatchSimulationService.simulateMatch(saveId, fixtureId),
      /PreMatchPreparationNotReady/,
      'Simulation must reject DRAFT preparation'
    );

    // Ensure starters and substitutes are registered if competition requires registration
    const { world: preSimWorld, metadata: preSimMeta } = await CareerService.loadCareerWorld(saveId);
    const fixObj = preSimWorld.fixtures.find(f => f.id === fixtureId)!;
    const reg = preSimWorld.transferMarket.registrations.autoRegisterSquad(
      fixObj.competitionId,
      preSimWorld.currentSeason,
      chosenClub.id,
      preSimWorld.players.filter(p => p.clubId === chosenClub.id)
    );
    for (const s of prep.startingXI) {
      if (!reg.registeredPlayerIds.includes(s.playerId) && !reg.under21PlayerIds.includes(s.playerId)) {
        reg.registeredPlayerIds.push(s.playerId);
      }
    }
    for (const subId of prep.substitutePlayerIds) {
      if (!reg.registeredPlayerIds.includes(subId) && !reg.under21PlayerIds.includes(subId)) {
        reg.registeredPlayerIds.push(subId);
      }
    }
    await CareerService.saveCareerWorld(saveId, preSimWorld, preSimMeta);

    const validation = await MatchdayService.validatePreparation(saveId, fixtureId);
    assert.strictEqual(validation.valid, true, `Lineup validation must pass: ${validation.errors.join(', ')}`);

    const readyPrep = await MatchdayService.markPreparationReady(saveId, fixtureId, prep.version);
    assert.strictEqual(readyPrep.preparationStatus, 'READY');

    // 15-17. Simulate Match and verify result, events, stats & simulation purity
    const starterIds = readyPrep.startingXI.map(s => s.playerId);
    const { world: worldBeforeSim } = await CareerService.loadCareerWorld(saveId);
    const starterCondBefore = new Map(
      starterIds.map(id => [id, worldBeforeSim.players.find(p => p.id === id)!.condition])
    );

    const simResult = await MatchSimulationService.simulateMatch(saveId, fixtureId);
    assert.strictEqual(simResult.status, 'COMPLETED');
    assert.ok(simResult.events.length > 0, 'Simulation must produce match events');
    assert.ok(simResult.playerPerformances.length >= 22, 'Simulation must produce player performances');
    assert.ok(simResult.stats, 'Simulation must produce match statistics');

    // Verify simulation purity: player condition unchanged before post-match processing
    const { world: worldAfterSim } = await CareerService.loadCareerWorld(saveId);
    for (const id of starterIds) {
      const p = worldAfterSim.players.find(pl => pl.id === id)!;
      assert.strictEqual(p.condition, starterCondBefore.get(id), 'simulateMatch must not mutate player condition');
    }

    // 18-20. Execute Post-Match Processing & verify lifecycle updates + standings
    const pmResult = await PostMatchProcessingService.processPostMatch(saveId, fixtureId);
    assert.strictEqual(pmResult.record.status, 'COMPLETED');
    assert.strictEqual(pmResult.alreadyCompleted, false);

    const { world: worldAfterPM, version: versionAfterPM } = await CareerService.loadCareerWorld(saveId);
    const playedStarters = starterIds
      .map(id => worldAfterPM.players.find(p => p.id === id)!)
      .filter(p => p.condition < (starterCondBefore.get(p.id) ?? 100));
    assert.ok(playedStarters.length > 0, 'Post-match processing must apply condition decay to starters');

    const standingsAfter = worldAfterPM.competitionManager.getStandings(fixObj.competitionId);
    const userStandingAfter = standingsAfter.find(s => s.clubId === chosenClub.id)!;
    assert.ok(userStandingAfter.played >= 1, 'Standings must reflect completed match');

    // 21-26. Advance Career Date, verify daily recovery, reload, and verify continuation
    const dateBeforeAdvance = worldAfterPM.currentDate.toISOString().split('T')[0];
    const advResult = await CareerService.advanceCareerDay(saveId);
    assert.strictEqual(advResult.success, true);
    assert.ok(advResult.version > versionAfterPM, 'Advance day must increment save version');

    const { world: reloadedWorld } = await CareerService.loadCareerWorld(saveId);
    const dateAfterAdvance = reloadedWorld.currentDate.toISOString().split('T')[0];
    assert.notStrictEqual(dateAfterAdvance, dateBeforeAdvance, 'Career date must advance by 1 day');

    const reloadedFixture = reloadedWorld.fixtures.find(f => f.id === fixtureId)!;
    assert.strictEqual(reloadedFixture.status, 'COMPLETED', 'Persisted fixture result must survive reload');
    assert.strictEqual(reloadedFixture.homeScore, simResult.homeScore);
    assert.strictEqual(reloadedFixture.awayScore, simResult.awayScore);

    const dash2 = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dash2.calendar.currentDate.split('T')[0], dateAfterAdvance, 'Dashboard must reflect new date');
    assert.ok(dash2.recentActivity.length >= 1, 'Dashboard must show recent match activity');

    // Verify next upcoming fixture or season-end state
    const upcomingUserFixtures = reloadedWorld.fixtures.filter(
      f => f.status === 'SCHEDULED' && (f.homeClubId === chosenClub.id || f.awayClubId === chosenClub.id)
    );
    const totalUserFixtures = reloadedWorld.fixtures.filter(
      f => f.homeClubId === chosenClub.id || f.awayClubId === chosenClub.id
    );
    assert.ok(totalUserFixtures.length >= 1, 'Career must contain club fixtures');
    if (multiSched.length > 0) {
      assert.ok(upcomingUserFixtures.length >= 1, 'Career with >=2 scheduled fixtures must still have subsequent scheduled fixtures');
    }

    // 27. Verify Career 2 isolation (creating & deleting Career 2 does not affect Career 1)
    const career2 = await CareerService.createCareer({
      clubId: secondClub.id,
      managerName: 'Isolated Manager 2',
      nationality: 'ESP',
      tacticalPhilosophy: 'TIKI_TAKA',
    });
    createdSaveIds.push(career2.saveId);

    const { world: world2 } = await CareerService.loadCareerWorld(career2.saveId);
    assert.strictEqual(world2.isHumanControlled(secondClub.id), true);
    assert.strictEqual(world2.isHumanControlled(chosenClub.id), false, 'Career 2 must not share Career 1 human club');
    assert.strictEqual(
      world2.fixtures.find(f => f.id === fixtureId)?.status,
      'SCHEDULED',
      'Career 1 match result must not leak into Career 2'
    );

    await worldRepository.deleteSaveGame(career2.saveId);
    const dash1StillIntact = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(dash1StillIntact.club?.id, chosenClub.id, 'Deleting Career 2 must not affect Career 1');
  });

  // =========================================================================
  // 2. Validation, Error Handling, Duplicate Requests & CAS Conflict Tests
  // =========================================================================
  await t.test('2. Negative & Guard Tests: Invalid lineup, injured/suspended rejection, duplicate requests, missing IDs & CAS conflict', async () => {
    const clubList = await ClubService.listClubs({ sortBy: 'reputation', sortOrder: 'desc', limit: 5, page: 1 });
    const scheduledSample = await prisma.fixture.findFirst({
      where: {
        status: 'SCHEDULED',
        competition: { format: 'LEAGUE', active: true },
      },
      select: { homeClubId: true },
    });
    assert.ok(scheduledSample, 'Core DB must have SCHEDULED fixtures');
    const club = clubList.clubs.find(c => c.id === scheduledSample!.homeClubId) ?? {
      id: scheduledSample!.homeClubId,
    };

    const career = await CareerService.createCareer({
      clubId: club.id,
      managerName: 'Guard Manager',
      nationality: 'GER',
      tacticalPhilosophy: 'BALANCED',
    });
    createdSaveIds.push(career.saveId);
    const saveId = career.saveId;

    // 2a. Invalid career ID
    await assert.rejects(
      () => CareerService.loadCareerWorld('non_existent_career_999'),
      /not found/i,
      'Loading non-existent career must reject cleanly'
    );

    // 2b. Invalid lineup (< 11 starters)
    const tactics = await TacticsService.getTactics(saveId);
    await assert.rejects(
      () =>
        TacticsService.updateLineup(saveId, {
          formation: tactics.formation,
          starters: tactics.starters.slice(0, 10).map(s => s.id),
          substitutes: [],
          expectedVersion: tactics.version,
        }),
      /11/i,
      'updateLineup with <11 starters must reject'
    );

    // 2c. Injured & suspended player rejection in matchday validation
    const nextMatch = await MatchdayService.getNextFixtureContext(saveId);
    const fixtureId = nextMatch.fixture!.id;
    const prep = await MatchdayService.getPreparation(saveId, fixtureId);
    const savedPrep = await MatchdayService.savePreparation(saveId, fixtureId, {
      formationId: prep.formationId,
      starters: prep.startingXI.map((s) => ({
        slotId: s.slotId,
        playerId: s.playerId,
        assignedPosition: s.assignedPosition,
        role: s.role,
      })),
      substitutePlayerIds: prep.substitutePlayerIds,
      captainId: prep.captainId,
      viceCaptainId: prep.viceCaptainId,
      teamInstructions: prep.teamInstructions,
      expectedVersion: prep.version,
    });

    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const fix = world.fixtures.find(f => f.id === fixtureId)!;
    const starter0 = world.players.find(p => p.id === prep.startingXI[0].playerId)!;
    const starter1 = world.players.find(p => p.id === prep.startingXI[1].playerId)!;

    starter0.isInjured = true;
    starter1.activeSuspensions = [
      {
        id: 'susp_stage5_guard',
        scopeType: 'KNOWN_COMPETITION',
        isLegacyUnclassified: false,
        competitionId: fix.competitionId,
        applicableCompetitionIds: [fix.competitionId],
        totalMatches: 1,
        matchesRemaining: 1,
        reason: 'RED_CARD',
        startDate: '2024-08-01',
      },
    ];
    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    const validationWithIneligible = await MatchdayService.validatePreparation(saveId, fixtureId);
    assert.strictEqual(validationWithIneligible.valid, false, 'Validation must fail when starter is injured or suspended');
    assert.ok(validationWithIneligible.errors.length >= 2, 'Errors must report both injured and suspended starters');

    // 2d. CAS conflict rejection on stale expectedVersion
    await assert.rejects(
      () => CareerService.saveCareerWorld(saveId, world, metadata, version), // stale version
      (err: unknown) => err instanceof ConcurrencyConflictError || String((err as Error)?.message).includes('ConcurrencyConflict'),
      'Stale expectedVersion must trigger ConcurrencyConflictError'
    );

    // 2e. Missing fixture rejection
    await assert.rejects(
      () => MatchdayService.getPreparation(saveId, 'MISSING_FIXTURE_999'),
      /not found/i,
      'Missing fixture must reject cleanly'
    );

    // 2f. Clear injury/suspension, simulate, and verify duplicate simulate + duplicate post-match idempotency
    const { world: cleanWorld, metadata: cleanMeta, version: cleanVer } = await CareerService.loadCareerWorld(saveId);
    cleanWorld.players.find(p => p.id === starter0.id)!.isInjured = false;
    cleanWorld.players.find(p => p.id === starter1.id)!.activeSuspensions = [];
    const reg = cleanWorld.transferMarket.registrations.autoRegisterSquad(
      fix.competitionId,
      cleanWorld.currentSeason,
      club.id,
      cleanWorld.players.filter(p => p.clubId === club.id)
    );
    for (const s of prep.startingXI) {
      if (!reg.registeredPlayerIds.includes(s.playerId) && !reg.under21PlayerIds.includes(s.playerId)) {
        reg.registeredPlayerIds.push(s.playerId);
      }
    }
    for (const subId of prep.substitutePlayerIds) {
      if (!reg.registeredPlayerIds.includes(subId) && !reg.under21PlayerIds.includes(subId)) {
        reg.registeredPlayerIds.push(subId);
      }
    }
    await CareerService.saveCareerWorld(saveId, cleanWorld, cleanMeta, cleanVer);

    const readyPrep = await MatchdayService.markPreparationReady(saveId, fixtureId, savedPrep.version);
    assert.strictEqual(readyPrep.preparationStatus, 'READY');

    const sim1 = await MatchSimulationService.simulateMatch(saveId, fixtureId);
    const sim2 = await MatchSimulationService.simulateMatch(saveId, fixtureId);
    assert.strictEqual(sim1.simulationId, sim2.simulationId, 'Duplicate simulateMatch must return same simulationId');
    assert.strictEqual(sim1.homeScore, sim2.homeScore);
    assert.strictEqual(sim1.awayScore, sim2.awayScore);

    // Post-match failure recovery + idempotency
    await assert.rejects(
      () =>
        PostMatchProcessingService.processPostMatch(saveId, fixtureId, {
          customSteps: [
            async () => {
              throw new Error('Stage5InjectedFailure');
            },
          ],
        }),
      /Stage5InjectedFailure/
    );

    const pm1 = await PostMatchProcessingService.processPostMatch(saveId, fixtureId);
    assert.strictEqual(pm1.record.status, 'COMPLETED');
    assert.strictEqual(pm1.alreadyCompleted, false);

    const pm2 = await PostMatchProcessingService.processPostMatch(saveId, fixtureId);
    assert.strictEqual(pm2.alreadyCompleted, true, 'Duplicate post-match request must be idempotent');
  });
});
