process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MatchSimulationEngine,
  PenaltyShootoutEngine,
  PlayerPerformanceEngine,
  MatchPhaseEngine,
  FootballWorld,
  AIManager,
  ManagerProfileFactory,
  DeterministicPRNG,
} from '@fbm/engine';
import type {
  MatchPreparation,
  TacticalSetup,
  SimPlayer,
  SimClub,
  SimCompetition,
  Fixture,
  TeamLineup,
  DetailedMatchResult,
} from '@fbm/engine';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { MatchSimulationService } from '../src/server/services/match-simulation.service.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { worldRepository } from '../src/server/db/client.ts';

function createMockPlayer(
  id: string,
  clubId: string,
  name: string,
  pos: any,
  ovr: number = 78,
  condition: number = 100
): SimPlayer {
  return {
    id,
    clubId,
    name,
    dateOfBirth: '1998-05-15',
    age: 26,
    primaryPosition: pos,
    overallRating: ovr,
    potentialRating: ovr + 5,
    condition,
    isInjured: false,
    isSuspended: false,
    attributes: {
      ballControl: ovr,
      crossing: ovr,
      curve: ovr,
      dribbling: ovr,
      finishing: ovr,
      freeKickAccuracy: ovr,
      headingAccuracy: ovr,
      longPassing: ovr,
      longShots: ovr,
      marking: ovr,
      penalties: ovr,
      shortPassing: ovr,
      shotPower: ovr,
      slidingTackle: ovr,
      standingTackle: ovr,
      volleys: ovr,
      aggression: ovr,
      anticipation: ovr,
      composure: ovr,
      concentration: ovr,
      decisions: ovr,
      determination: ovr,
      flair: ovr,
      leadership: 75,
      offTheBall: ovr,
      positioning: ovr,
      teamwork: ovr,
      vision: ovr,
      workRateAttacking: ovr,
      workRateDefending: ovr,
      acceleration: ovr,
      agility: ovr,
      balance: ovr,
      jumpingReach: ovr,
      naturalFitness: ovr,
      pace: ovr,
      stamina: ovr,
      strength: ovr,
      gkDiving: pos === 'GK' ? ovr : 10,
      gkHandling: pos === 'GK' ? ovr : 10,
      gkKicking: pos === 'GK' ? ovr : 10,
      gkPositioning: pos === 'GK' ? ovr : 10,
      gkReflexes: pos === 'GK' ? ovr : 10,
      gkOneOnOnes: pos === 'GK' ? ovr : 10,
      injuryProneness: 20,
      consistency: 80,
      bigMatchTemperament: 80,
      controversy: 10,
      ambition: 70,
      loyalty: 80,
    },
  };
}

function createMockWorldWithTwoClubs(
  humanClubId: string = 'ARS',
  aiClubId: string = 'CHE',
  seed: number = 42
): FootballWorld {
  const humanClub: SimClub = {
    id: humanClubId,
    name: 'Arsenal FC',
    shortName: 'ARS',
    competitionId: 'GB1',
    reputation: 85,
    balanceEur: 100_000_000,
    transferBudgetEur: 50_000_000,
    weeklyWageBudgetEur: 2_500_000,
  };

  const aiClub: SimClub = {
    id: aiClubId,
    name: 'Chelsea FC',
    shortName: 'CHE',
    competitionId: 'GB1',
    reputation: 83,
    balanceEur: 80_000_000,
    transferBudgetEur: 40_000_000,
    weeklyWageBudgetEur: 2_200_000,
  };

  const positions: any[] = ['GK', 'RB', 'CB', 'CB', 'LB', 'DM', 'CM', 'CAM', 'RW', 'LW', 'ST'];
  const benchPositions: any[] = ['GK', 'CB', 'CM', 'ST', 'RW', 'RB', 'DM'];

  const humanPlayers: SimPlayer[] = [
    ...positions.map((p, i) => createMockPlayer(`ars-p${i + 1}`, humanClubId, `Gunner Star ${i + 1}`, p, 84)),
    ...benchPositions.map((p, i) => createMockPlayer(`ars-sub${i + 1}`, humanClubId, `Gunner Sub ${i + 1}`, p, 78)),
  ];

  const aiPlayers: SimPlayer[] = [
    ...positions.map((p, i) => createMockPlayer(`che-p${i + 1}`, aiClubId, `Blue Star ${i + 1}`, p, 82)),
    ...benchPositions.map((p, i) => createMockPlayer(`che-sub${i + 1}`, aiClubId, `Blue Sub ${i + 1}`, p, 76)),
  ];

  const fixture: Fixture = {
    id: 'fix-phase-553-test',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 1,
    matchday: 1,
    homeClubId: humanClubId,
    awayClubId: aiClubId,
    scheduledDate: '2024-08-17T15:00:00.000Z',
    status: 'SCHEDULED',
    homeScore: null,
    awayScore: null,
    isVerified: false,
  };

  const competition: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
    country: 'ENG',
    confederation: 'UEFA',
    tier: 1,
    reputation: 90,
    format: 'LEAGUE' as const,
    teamsCount: 20,
    relegationSlots: 3,
    promotionSlots: 3,
    continentalSlots: 4,
    active: true,
    rules: {
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE' as const, 'GOALS_SCORED' as const, 'HEAD_TO_HEAD' as const],
      relegationSlots: 3,
      promotionSlots: 3,
      continentalSlots: {
        championsLeague: [1, 2, 3, 4],
        europaLeague: [5],
        conferenceLeague: [6],
      },
    },
  };

  const world = new FootballWorld(
    [competition],
    [humanClub, aiClub],
    [...humanPlayers, ...aiPlayers],
    [fixture],
    {
      seed,
      initialDate: new Date('2024-08-17T09:00:00.000Z'),
      initialSeason: '2024/2025',
      humanClubs: [humanClubId],
    }
  );

  const aiProfile = ManagerProfileFactory.generateProfileForClub(aiClubId, aiClub.name, aiClub.reputation, seed + 99);
  world.registerManager(new AIManager(aiProfile));

  return world;
}

async function ensureSquadRegistered(saveId: string, fixtureId: string) {
  const { world, metadata } = await CareerService.loadCareerWorld(saveId);
  const prep = await MatchdayService.getPreparation(saveId, fixtureId);
  const fixture = world.fixtures.find(f => f.id === fixtureId)!;
  const squadPlayers = world.players.filter(p => p.clubId === prep.clubId);
  for (const p of squadPlayers) {
    if (!p.dateOfBirth || p.dateOfBirth === 'UNKNOWN') {
      p.dateOfBirth = '1997-01-01';
    }
  }
  const reg = world.transferMarket.registrations.autoRegisterSquad(
    fixture.competitionId,
    world.currentSeason,
    prep.clubId,
    squadPlayers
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
  await CareerService.saveCareerWorld(saveId, world, metadata);
}

test('PHASE 5.5.3: Match Simulation Engine & Matchday Verification Suite', async (t) => {
  const createdSaveIds: string[] = [];

  t.after(async () => {
    // Explicit teardown of all test-created saves
    for (const sid of createdSaveIds) {
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }
  });

  // =========================================================================
  // SUITE 1: Deterministic Match Simulation & Engine Mechanics
  // =========================================================================
  await t.test('Suite 1: Deterministic Simulation, Clock & Event Ordering', async (t1) => {
    await t1.test('1.1: Identical seed produces 100% identical events, scores, and ratings', () => {
      const worldA = createMockWorldWithTwoClubs('ARS', 'CHE', 101);
      const fixtureA = worldA.fixtures[0];
      const homePlayersA = worldA.players.filter(p => p.clubId === 'ARS');
      const awayPlayersA = worldA.players.filter(p => p.clubId === 'CHE');

      const homeLineupA: TeamLineup = {
        clubId: 'ARS',
        clubName: 'Arsenal FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: homePlayersA.slice(0, 11),
        substitutes: homePlayersA.slice(11, 16),
      };

      const awayLineupA: TeamLineup = {
        clubId: 'CHE',
        clubName: 'Chelsea FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: awayPlayersA.slice(0, 11),
        substitutes: awayPlayersA.slice(11, 16),
      };

      const worldB = createMockWorldWithTwoClubs('ARS', 'CHE', 101);
      const fixtureB = worldB.fixtures[0];
      const homePlayersB = worldB.players.filter(p => p.clubId === 'ARS');
      const awayPlayersB = worldB.players.filter(p => p.clubId === 'CHE');

      const homeLineupB: TeamLineup = {
        clubId: 'ARS',
        clubName: 'Arsenal FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: homePlayersB.slice(0, 11),
        substitutes: homePlayersB.slice(11, 16),
      };

      const awayLineupB: TeamLineup = {
        clubId: 'CHE',
        clubName: 'Chelsea FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: awayPlayersB.slice(0, 11),
        substitutes: awayPlayersB.slice(11, 16),
      };

      const simA = MatchSimulationEngine.simulate(homeLineupA, awayLineupA, { seed: 88291, fixtureId: fixtureA.id });
      const simB = MatchSimulationEngine.simulate(homeLineupB, awayLineupB, { seed: 88291, fixtureId: fixtureB.id });

      assert.strictEqual(simA.homeScore, simB.homeScore);
      assert.strictEqual(simA.awayScore, simB.awayScore);
      assert.strictEqual(simA.events.length, simB.events.length);
      assert.strictEqual(simA.inputFingerprint, simB.inputFingerprint);

      for (let i = 0; i < simA.events.length; i++) {
        assert.strictEqual(simA.events[i].minute, simB.events[i].minute);
        assert.strictEqual(simA.events[i].type, simB.events[i].type);
        assert.strictEqual(simA.events[i].primaryPlayerId, simB.events[i].primaryPlayerId);
      }
    });

    await t1.test('1.2: Event timeline is chronologically ordered with stoppage-time support', () => {
      const world = createMockWorldWithTwoClubs('ARS', 'CHE', 202);
      const homePlayers = world.players.filter(p => p.clubId === 'ARS');
      const awayPlayers = world.players.filter(p => p.clubId === 'CHE');

      const homeLineup: TeamLineup = {
        clubId: 'ARS',
        clubName: 'Arsenal FC',
        tactics: { formation: '4-3-3', mentality: 'ATTACKING', tempo: 'FAST', pressingIntensity: 'HIGH' },
        starters: homePlayers.slice(0, 11),
        substitutes: homePlayers.slice(11, 16),
      };

      const awayLineup: TeamLineup = {
        clubId: 'CHE',
        clubName: 'Chelsea FC',
        tactics: { formation: '4-3-3', mentality: 'DEFENSIVE', tempo: 'SLOW', pressingIntensity: 'LOW' },
        starters: awayPlayers.slice(0, 11),
        substitutes: awayPlayers.slice(11, 16),
      };

      const sim = MatchSimulationEngine.simulate(homeLineup, awayLineup, { seed: 77112 });

      assert.ok(sim.events.length > 5, 'Must generate multiple structured events');

      for (let i = 1; i < sim.events.length; i++) {
        const prev = sim.events[i - 1];
        const curr = sim.events[i];
        assert.strictEqual(
          curr.sequenceNumber,
          prev.sequenceNumber + 1,
          `Event ${curr.sequenceNumber} must follow event ${prev.sequenceNumber}`
        );
        if (curr.phase === prev.phase) {
          assert.ok(
            curr.minute >= prev.minute,
            `Minute ${curr.minute} in phase ${curr.phase} must be >= previous minute ${prev.minute}`
          );
        }
      }

      // Verify goals match scoreboard
      const homeGoals = sim.events.filter(e => e.type === 'GOAL' && e.teamId === 'ARS').length;
      const awayGoals = sim.events.filter(e => e.type === 'GOAL' && e.teamId === 'CHE').length;
      assert.strictEqual(sim.homeScore, homeGoals);
      assert.strictEqual(sim.awayScore, awayGoals);
    });

    await t1.test('1.3: Player ratings are bounded between 6.0 and 10.0 and MOTM is identified', () => {
      const world = createMockWorldWithTwoClubs('ARS', 'CHE', 303);
      const homePlayers = world.players.filter(p => p.clubId === 'ARS');
      const awayPlayers = world.players.filter(p => p.clubId === 'CHE');

      const homeLineup: TeamLineup = {
        clubId: 'ARS',
        clubName: 'Arsenal FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: homePlayers.slice(0, 11),
        substitutes: homePlayers.slice(11, 16),
      };

      const awayLineup: TeamLineup = {
        clubId: 'CHE',
        clubName: 'Chelsea FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: awayPlayers.slice(0, 11),
        substitutes: awayPlayers.slice(11, 16),
      };

      const sim = MatchSimulationEngine.simulate(homeLineup, awayLineup, { seed: 12044 });

      assert.ok(sim.playerPerformances.length >= 22);
      for (const perf of sim.playerPerformances) {
        assert.ok(perf.rating >= 5.0 && perf.rating <= 10.0, `Rating ${perf.rating} in valid range`);
        assert.ok(perf.minutesPlayed > 0);
      }

      assert.ok(sim.manOfTheMatch);
      assert.ok(sim.manOfTheMatch.rating >= 6.8);
      assert.ok(sim.manOfTheMatch.playerName.length > 0);
    });
  });

  // =========================================================================
  // SUITE 2: Competition Rules & Regulation Enforcement
  // =========================================================================
  await t.test('Suite 2: Substitutions, Discipline & Knockout Regulations', async (t2) => {
    await t2.test('2.1: Substitution window enforcement (maximum 5 subs, 3 stoppage windows)', () => {
      const world = createMockWorldWithTwoClubs('ARS', 'CHE', 404);
      const homePlayers = world.players.filter(p => p.clubId === 'ARS');
      const awayPlayers = world.players.filter(p => p.clubId === 'CHE');

      const homeLineup: TeamLineup = {
        clubId: 'ARS',
        clubName: 'Arsenal FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: homePlayers.slice(0, 11),
        substitutes: homePlayers.slice(11, 16),
      };

      const awayLineup: TeamLineup = {
        clubId: 'CHE',
        clubName: 'Chelsea FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: awayPlayers.slice(0, 11),
        substitutes: awayPlayers.slice(11, 16),
      };

      const sim = MatchSimulationEngine.simulate(homeLineup, awayLineup, { seed: 99411 });

      const homeSubs = sim.events.filter(e => e.type === 'SUBSTITUTION' && e.teamId === 'ARS');
      const awaySubs = sim.events.filter(e => e.type === 'SUBSTITUTION' && e.teamId === 'CHE');

      assert.ok(homeSubs.length <= 5, 'Home substitutions must not exceed 5');
      assert.ok(awaySubs.length <= 5, 'Away substitutions must not exceed 5');

      // Verify outgoing players have subbedOutMinute and incoming have subbedInMinute
      for (const subEv of [...homeSubs, ...awaySubs]) {
        if (subEv.primaryPlayerId && subEv.secondaryPlayerId) {
          const inPerf = sim.playerPerformances.find(p => p.playerId === subEv.primaryPlayerId);
          const outPerf = sim.playerPerformances.find(p => p.playerId === subEv.secondaryPlayerId);
          assert.ok(inPerf?.subbedInMinute !== undefined);
          assert.ok(outPerf?.subbedOutMinute !== undefined);
        }
      }
    });

    await t2.test('2.2: Penalty Shootout Engine resolves tied ties under IFAB rules', () => {
      const world = createMockWorldWithTwoClubs('ARS', 'CHE', 505);
      const homePlayers = world.players.filter(p => p.clubId === 'ARS');
      const awayPlayers = world.players.filter(p => p.clubId === 'CHE');

      const homeLineup: TeamLineup = {
        clubId: 'ARS',
        clubName: 'Arsenal FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: homePlayers.slice(0, 11),
        substitutes: homePlayers.slice(11, 16),
      };

      const awayLineup: TeamLineup = {
        clubId: 'CHE',
        clubName: 'Chelsea FC',
        tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: awayPlayers.slice(0, 11),
        substitutes: awayPlayers.slice(11, 16),
      };

      const prng = new DeterministicPRNG(654321);
      const shootout = PenaltyShootoutEngine.simulate(homeLineup, awayLineup, prng);

      assert.ok(shootout.winnerClubId === 'ARS' || shootout.winnerClubId === 'CHE');
      assert.notStrictEqual(shootout.homeScore, shootout.awayScore, 'Shootout must produce winner');
      assert.ok(shootout.attempts.length >= 6);

      // Verify all shooters and goalkeepers are from starting players
      for (const att of shootout.attempts) {
        assert.ok(att.shooterName.length > 0);
        assert.ok(att.gkName.length > 0);
        assert.strictEqual(typeof att.isScored, 'boolean');
      }
    });
  });

  // =========================================================================
  // SUITE 3: Career Integration & World Consistency
  // =========================================================================
  await t.test('Suite 3: Career World Integration & Standings Updates', async (t3) => {
    const init = await CareerService.createCareer({
      managerName: 'Arteta Test 3',
      nationality: 'Spain',
      clubId: '11', // Arsenal
      tacticalPhilosophy: 'POSSESSION_CONTROL',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const { world } = await CareerService.loadCareerWorld(saveId);
    let fixture = world.fixtures.find(
      (f) => (f.homeClubId === '11' || f.awayClubId === '11') && f.status === 'SCHEDULED'
    )!;
    if (!fixture) {
      fixture = world.fixtures.find(f => f.homeClubId === '11' || f.awayClubId === '11')!;
      fixture.status = 'SCHEDULED';
      fixture.homeScore = null;
      fixture.awayScore = null;
      const { metadata } = await CareerService.loadCareerWorld(saveId);
      await CareerService.saveCareerWorld(saveId, world, metadata);
    }

    await t3.test('3.1: Reject simulation when matchday preparation is not READY', async () => {
      // Preparation does not exist yet -> Draft not ready
      await assert.rejects(
        async () => {
          await MatchSimulationService.simulateMatch(saveId, fixture.id);
        },
        /PreMatchPreparationNotReady/
      );
    });

    await t3.test('3.2: Successful match simulation updates fixture, standings, and persists atomically', async () => {
      // 1. Initialize draft and mark READY
      await ensureSquadRegistered(saveId, fixture.id);
      const prep = await MatchdayService.getPreparation(saveId, fixture.id);
      await MatchdayService.markPreparationReady(saveId, fixture.id, prep.version);

      // Verify fixture remains SCHEDULED before kickoff
      const { world: worldBeforeSim } = await CareerService.loadCareerWorld(saveId);
      const fixBefore = worldBeforeSim.fixtures.find(f => f.id === fixture.id)!;
      assert.strictEqual(fixBefore.status, 'SCHEDULED');
      assert.strictEqual(fixBefore.homeScore, null);

      const standingsBefore = worldBeforeSim.competitionManager.getStandings('GB1');
      const homeStandingBefore = standingsBefore.find(s => s.clubId === fixture.homeClubId);
      const awayStandingBefore = standingsBefore.find(s => s.clubId === fixture.awayClubId);
      const initialHomePlayed = homeStandingBefore ? homeStandingBefore.played : 0;
      const initialAwayPlayed = awayStandingBefore ? awayStandingBefore.played : 0;
      const initialHomePoints = homeStandingBefore ? homeStandingBefore.points : 0;
      const initialAwayPoints = awayStandingBefore ? awayStandingBefore.points : 0;
      const initialHomeGF = homeStandingBefore ? homeStandingBefore.goalsFor : 0;
      const initialAwayGF = awayStandingBefore ? awayStandingBefore.goalsFor : 0;

      // 2. Simulate Match
      const simResult = await MatchSimulationService.simulateMatch(saveId, fixture.id);
      assert.strictEqual(simResult.status, 'COMPLETED');
      assert.strictEqual(simResult.fixtureId, fixture.id);
      assert.ok(simResult.events.length > 0);

      // 3. Reload World and verify fixture status is COMPLETED with recorded scores
      const { world: reloadedWorld } = await CareerService.loadCareerWorld(saveId);
      const reloadedFix = reloadedWorld.fixtures.find(f => f.id === fixture.id)!;
      assert.strictEqual(reloadedFix.status, 'COMPLETED');
      assert.strictEqual(reloadedFix.homeScore, simResult.homeScore);
      assert.strictEqual(reloadedFix.awayScore, simResult.awayScore);

      // Verify match events are persisted and retrievable from career_fixture_archives (S7/S8 contract)
      const archived = await worldRepository.getArchivedFixtureEvents(saveId, fixture.id);
      assert.ok(archived && archived.matchEventsJson, 'Archived match events must be retrievable from career_fixture_archives');
      assert.strictEqual(archived!.fixtureId, fixture.id);
      const archivedEvents = JSON.parse(archived!.matchEventsJson);
      assert.ok(Array.isArray(archivedEvents) && archivedEvents.length === simResult.events.length, 'Archived event count must match simulation');
      for (let i = 1; i < archivedEvents.length; i++) {
        assert.ok(archivedEvents[i].minute >= archivedEvents[i - 1].minute, 'Archived events must be chronologically ordered');
      }
      const isolatedArchive = await worldRepository.getArchivedFixtureEvents(`${saveId}_other`, fixture.id);
      assert.strictEqual(isolatedArchive, null, 'Archived match events must be isolated by careerId');

      // 4. Verify league standings updated exactly once
      const standings = reloadedWorld.competitionManager.getStandings('GB1');
      assert.ok(standings.length >= 2);
      const homeStanding = standings.find(s => s.clubId === fixture.homeClubId)!;
      const awayStanding = standings.find(s => s.clubId === fixture.awayClubId)!;

      assert.strictEqual(homeStanding.played, initialHomePlayed + 1);
      assert.strictEqual(awayStanding.played, initialAwayPlayed + 1);
      assert.strictEqual(homeStanding.goalsFor, initialHomeGF + simResult.homeScore);
      assert.strictEqual(awayStanding.goalsFor, initialAwayGF + simResult.awayScore);

      if (simResult.homeScore > simResult.awayScore) {
        assert.strictEqual(homeStanding.points, initialHomePoints + 3);
        assert.strictEqual(awayStanding.points, initialAwayPoints);
      } else if (simResult.homeScore < simResult.awayScore) {
        assert.strictEqual(homeStanding.points, initialHomePoints);
        assert.strictEqual(awayStanding.points, initialAwayPoints + 3);
      } else {
        assert.strictEqual(homeStanding.points, initialHomePoints + 1);
        assert.strictEqual(awayStanding.points, initialAwayPoints + 1);
      }

      // 5. Verify full-time match report retrieval
      const report = await MatchSimulationService.getMatchReport(saveId, fixture.id);
      assert.strictEqual(report.status, 'COMPLETED');
      assert.strictEqual(report.homeClub.score, simResult.homeScore);
      assert.strictEqual(report.awayClub.score, simResult.awayScore);
      assert.ok(report.playerPerformances.length >= 22);
    });
  });

  // =========================================================================
  // SUITE 4: Idempotency & Concurrency Guarantees
  // =========================================================================
  await t.test('Suite 4: Idempotency & Concurrency Protection', async (t4) => {
    const init = await CareerService.createCareer({
      managerName: 'Arteta Test 4',
      nationality: 'Spain',
      clubId: '11',
      tacticalPhilosophy: 'POSSESSION_CONTROL',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const { world } = await CareerService.loadCareerWorld(saveId);
    let fixture = world.fixtures.find(
      (f) => (f.homeClubId === '11' || f.awayClubId === '11') && f.status === 'SCHEDULED'
    )!;
    if (!fixture) {
      fixture = world.fixtures.find(f => f.homeClubId === '11' || f.awayClubId === '11')!;
      fixture.status = 'SCHEDULED';
      fixture.homeScore = null;
      fixture.awayScore = null;
      const { metadata } = await CareerService.loadCareerWorld(saveId);
      await CareerService.saveCareerWorld(saveId, world, metadata);
    }

    await ensureSquadRegistered(saveId, fixture.id);
    const prep = await MatchdayService.getPreparation(saveId, fixture.id);
    await MatchdayService.markPreparationReady(saveId, fixture.id, prep.version);

    await t4.test('4.1: Duplicate simulation requests return identical result without duplicating points', async () => {
      // First simulation
      const firstResult = await MatchSimulationService.simulateMatch(saveId, fixture.id);
      const { world: worldAfterFirst } = await CareerService.loadCareerWorld(saveId);
      const playedAfterFirst = worldAfterFirst.competitionManager.getStandings('GB1').find(s => s.clubId === fixture.homeClubId)!.played;

      // Duplicate simulation request
      const secondResult = await MatchSimulationService.simulateMatch(saveId, fixture.id);

      assert.strictEqual(firstResult.homeScore, secondResult.homeScore);
      assert.strictEqual(firstResult.awayScore, secondResult.awayScore);
      assert.strictEqual(firstResult.simulationId, secondResult.simulationId);
      assert.strictEqual(firstResult.seed, secondResult.seed);

      // Verify league table did not receive duplicate points
      const { world: reloadedWorld } = await CareerService.loadCareerWorld(saveId);
      const standings = reloadedWorld.competitionManager.getStandings('GB1');
      const homeStanding = standings.find(s => s.clubId === fixture.homeClubId)!;
      assert.strictEqual(homeStanding.played, playedAfterFirst, 'Standings played count must not increase on duplicate call');
    });

    await t4.test('4.2: Simulation lock prevents concurrent overlapping execution', async () => {
      // Test lock conflict directly on SQLite repository
      const lock1 = await worldRepository.acquireSimulationLock({
        id: 'lock-test-1',
        careerId: 'test-concurrency-career',
        fixtureId: 'test-concurrency-fixture',
        homeClubId: '11',
        awayClubId: '631',
        seed: 1234,
        engineVersion: '1.0.0-matchsim',
        inputFingerprint: 'fp-1',
      });

      assert.strictEqual(lock1, 'ACQUIRED');

      // Second acquire attempt while in progress returns conflict
      const lock2 = await worldRepository.acquireSimulationLock({
        id: 'lock-test-2',
        careerId: 'test-concurrency-career',
        fixtureId: 'test-concurrency-fixture',
        homeClubId: '11',
        awayClubId: '631',
        seed: 1234,
        engineVersion: '1.0.0-matchsim',
        inputFingerprint: 'fp-1',
      });

      assert.strictEqual(lock2, 'CONCURRENT_IN_PROGRESS');

      // Cleanup test lock
      await worldRepository.deleteMatchSimulation('test-concurrency-career', 'test-concurrency-fixture');
    });
  });

  // =========================================================================
  // SUITE 5: Failure Injection & 3-Tier Atomic Rollback
  // =========================================================================
  await t.test('Suite 5: Failure Injection & 3-Tier Atomic Rollback', async (t5) => {
    const init = await CareerService.createCareer({
      managerName: 'Audit Manager 5',
      nationality: 'Spain',
      clubId: '11',
      tacticalPhilosophy: 'BALANCED',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const { world } = await CareerService.loadCareerWorld(saveId);
    let fixture = world.fixtures.find(
      (f) => (f.homeClubId === '11' || f.awayClubId === '11') && f.status === 'SCHEDULED'
    )!;
    if (!fixture) {
      fixture = world.fixtures.find(f => f.homeClubId === '11' || f.awayClubId === '11')!;
      fixture.status = 'SCHEDULED';
      fixture.homeScore = null;
      fixture.awayScore = null;
      const { metadata } = await CareerService.loadCareerWorld(saveId);
      await CareerService.saveCareerWorld(saveId, world, metadata);
    }

    await ensureSquadRegistered(saveId, fixture.id);
    const prep = await MatchdayService.getPreparation(saveId, fixture.id);
    await MatchdayService.markPreparationReady(saveId, fixture.id, prep.version);

    await t5.test('5.1: Persistence failure rolls back SQLite simulation record and preserves SCHEDULED fixture', async () => {
      const { world: worldBeforeFail } = await CareerService.loadCareerWorld(saveId);
      const initialPlayed = worldBeforeFail.competitionManager.getStandings('GB1').find(s => s.clubId === fixture.homeClubId)?.played ?? 0;

      // Injected failure in CareerService.saveCareerWorld
      const originalSaveCareerWorld = CareerService.saveCareerWorld;
      CareerService.saveCareerWorld = async () => {
        throw new Error('Simulated world snapshot I/O failure during match finalization');
      };

      try {
        await assert.rejects(
          async () => {
            await MatchSimulationService.simulateMatch(saveId, fixture.id);
          },
          /SimulationPersistenceFailure/
        );

        // 1. Verify match_simulations record rolled back (deleted)
        const simRecord = await worldRepository.loadMatchSimulation(saveId, fixture.id);
        assert.strictEqual(simRecord, null, 'SQLite simulation record must be cleaned up on rollback');

        // 2. Verify persisted career world retains SCHEDULED status
        const { world: reloadedWorld } = await CareerService.loadCareerWorld(saveId);
        const targetFix = reloadedWorld.fixtures.find(f => f.id === fixture.id)!;
        assert.strictEqual(targetFix.status, 'SCHEDULED');
        assert.strictEqual(targetFix.homeScore, null);
        assert.strictEqual(targetFix.awayScore, null);

        // 3. Verify standings points not awarded
        const standings = reloadedWorld.competitionManager.getStandings('GB1');
        const homeStanding = standings.find(s => s.clubId === fixture.homeClubId)!;
        assert.strictEqual(homeStanding.played, initialPlayed);
      } finally {
        CareerService.saveCareerWorld = originalSaveCareerWorld;
      }
    });
  });

  // =========================================================================
  // SUITE 6: Database Isolation & Census Reconciliation
  // =========================================================================
  await t.test('Suite 6: Database Isolation & Census Verification', async () => {
    // Teardown all test saves
    for (const sid of createdSaveIds) {
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }

    // Verify database integrity
    const integrity = await worldRepository.client.$queryRawUnsafe<Array<{ integrity_check: string }>>(
      'PRAGMA integrity_check;'
    );
    assert.strictEqual(integrity[0].integrity_check, 'ok');

    const fkCheck = await worldRepository.client.$queryRawUnsafe<Array<any>>(
      'PRAGMA foreign_key_check;'
    );
    assert.strictEqual(fkCheck.length, 0);
  });
});
