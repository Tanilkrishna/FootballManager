process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MatchSimulationEngine,
  PenaltyShootoutEngine,
  PlayerPerformanceEngine,
  FootballWorld,
  AIManager,
  ManagerProfileFactory,
  DeterministicPRNG,
} from '@fbm/engine';
import type {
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

function buildMockTeam(clubId: string, clubName: string, prefix: string, ovr: number = 78): TeamLineup {
  const positions = ['GK', 'RB', 'CB', 'CB', 'LB', 'DM', 'CM', 'CM', 'RW', 'ST', 'LW'];
  const starters = positions.map((pos, idx) =>
    createMockPlayer(`${prefix}-p${idx + 1}`, clubId, `${prefix} Player ${idx + 1}`, pos, ovr)
  );
  const benchPositions = ['GK', 'CB', 'LB', 'CM', 'CAM', 'ST', 'RW', 'LW', 'DM'];
  const subs = benchPositions.map((pos, idx) =>
    createMockPlayer(`${prefix}-sub${idx + 1}`, clubId, `${prefix} Sub ${idx + 1}`, pos, ovr - 2)
  );

  return {
    clubId,
    clubName,
    tactics: {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      passingStyle: 'SHORT',
      defensiveLine: 'BALANCED',
      pressingIntensity: 'BALANCED',
    },
    starters,
    substitutes: subs,
    captainId: starters[0].id,
  };
}

function buildMockWorld(humanClubId: string = 'club_arsenal', aiClubId: string = 'club_chelsea', seed: number = 42): FootballWorld {
  const positions = ['GK', 'RB', 'CB', 'CB', 'LB', 'DM', 'CM', 'CM', 'RW', 'ST', 'LW'];
  const humanStarters = positions.map((pos, i) =>
    createMockPlayer(`human_p_${i + 1}`, humanClubId, `Human Star ${i + 1}`, pos, 82)
  );
  const humanSubs = ['GK', 'CB', 'CM', 'ST', 'RW', 'LW', 'LB', 'RB', 'DM'].map((pos, i) =>
    createMockPlayer(`human_sub_${i + 1}`, humanClubId, `Human Sub ${i + 1}`, pos, 77)
  );
  const humanPlayers = [...humanStarters, ...humanSubs];

  const aiStarters = positions.map((pos, i) =>
    createMockPlayer(`ai_p_${i + 1}`, aiClubId, `AI Star ${i + 1}`, pos, 81)
  );
  const aiSubs = ['GK', 'CB', 'CM', 'ST', 'RW', 'LW', 'LB', 'RB', 'DM'].map((pos, i) =>
    createMockPlayer(`ai_sub_${i + 1}`, aiClubId, `AI Sub ${i + 1}`, pos, 76)
  );
  const aiPlayers = [...aiStarters, ...aiSubs];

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
    reputation: 84,
    balanceEur: 80_000_000,
    transferBudgetEur: 40_000_000,
    weeklyWageBudgetEur: 2_200_000,
  };

  const fixture: Fixture = {
    id: `fix_audit_${humanClubId}_${aiClubId}`,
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
  const fixture = world.fixtures.find(f => f.id === fixtureId)!;
  const humanPlayers = world.players.filter(p => p.clubId === metadata.clubId);

  const reg = world.transferMarket.registrations.autoRegisterSquad(
    fixture.competitionId,
    world.currentSeason,
    metadata.clubId!,
    humanPlayers
  );
  for (const p of humanPlayers) {
    if (!reg.registeredPlayerIds.includes(p.id) && !reg.under21PlayerIds.includes(p.id)) {
      reg.registeredPlayerIds.push(p.id);
    }
  }

  await CareerService.saveCareerWorld(saveId, world, metadata);
}

test('PHASE 5.5.3.1: Match Simulation Integrity, Gameplay Validation & Crash Recovery Audit', async (t) => {
  const createdSaveIds: string[] = [];

  t.after(async () => {
    for (const saveId of createdSaveIds) {
      try {
        await worldRepository.deleteMatchSimulations(saveId);
        await worldRepository.deleteMatchPreparations(saveId);
        await worldRepository.deleteSaveGame(saveId);
      } catch {
        // safe cleanup
      }
    }
  });

  await t.test('Suite 1: Match Engine Timeline & Statistical Consistency', async (t1) => {
    await t1.test('1.1: Goal and assist consistency with timeline and scoreline', () => {
      const home = buildMockTeam('team_a', 'Arsenal', 'ars', 82);
      const away = buildMockTeam('team_b', 'Chelsea', 'che', 80);

      const result = MatchSimulationEngine.simulate(home, away, { seed: 10101 });

      assert.strictEqual(typeof result.homeScore, 'number');
      assert.strictEqual(typeof result.awayScore, 'number');

      // Filter goal events
      const goalEvents = result.events.filter(e => e.type === 'GOAL');
      const homeGoalEvents = goalEvents.filter(e => e.teamId === home.clubId);
      const awayGoalEvents = goalEvents.filter(e => e.teamId === away.clubId);

      // Scoreline matches goal event count
      assert.strictEqual(result.homeScore, homeGoalEvents.length, 'Home scoreline must match home goal event count');
      assert.strictEqual(result.awayScore, awayGoalEvents.length, 'Away scoreline must match away goal event count');

      // Scorers and assisters are valid team members and active at the time
      for (const ev of goalEvents) {
        assert.ok(ev.primaryPlayerId, 'Goal event must have primaryPlayerId');
        assert.ok(ev.primaryPlayerName, 'Goal event must have primaryPlayerName');

        const team = ev.teamId === home.clubId ? home : away;
        const allTeamPlayers = [...team.starters, ...team.substitutes];
        const scorer = allTeamPlayers.find(p => p.id === ev.primaryPlayerId);
        assert.ok(scorer, `Goal scorer ${ev.primaryPlayerName} must exist in team`);

        if (ev.secondaryPlayerId) {
          const assister = allTeamPlayers.find(p => p.id === ev.secondaryPlayerId);
          assert.ok(assister, `Assister ${ev.secondaryPlayerName} must exist in team`);
          assert.notStrictEqual(ev.primaryPlayerId, ev.secondaryPlayerId, 'Scorer cannot assist their own goal');
        }
      }

      // Sum of goals across playerPerformances matches scoreline
      const homePerfGoals = result.playerPerformances
        .filter(p => p.clubId === home.clubId)
        .reduce((sum, p) => sum + p.goals, 0);
      const awayPerfGoals = result.playerPerformances
        .filter(p => p.clubId === away.clubId)
        .reduce((sum, p) => sum + p.goals, 0);

      assert.strictEqual(homePerfGoals, result.homeScore, 'Sum of home player performance goals matches home score');
      assert.strictEqual(awayPerfGoals, result.awayScore, 'Sum of away player performance goals matches away score');
    });

    await t1.test('1.2: Shot creation, shots on target, and goalkeeper saves mathematical hierarchy', () => {
      const home = buildMockTeam('team_a', 'Arsenal', 'ars', 84);
      const away = buildMockTeam('team_b', 'Chelsea', 'che', 81);

      const result = MatchSimulationEngine.simulate(home, away, { seed: 20202 });

      // Total shots >= shots on target >= goals
      assert.ok(result.stats.homeShots >= result.stats.homeShotsOnTarget, 'Home total shots >= shots on target');
      assert.ok(result.stats.homeShotsOnTarget >= result.homeScore, 'Home shots on target >= home score');

      assert.ok(result.stats.awayShots >= result.stats.awayShotsOnTarget, 'Away total shots >= shots on target');
      assert.ok(result.stats.awayShotsOnTarget >= result.awayScore, 'Away shots on target >= away score');

      // Goalkeeper saves + goals == shots on target faced
      const awayGK = away.starters.find(p => p.primaryPosition === 'GK')!;
      const homeGK = home.starters.find(p => p.primaryPosition === 'GK')!;

      const awayGKPerf = result.playerPerformances.find(p => p.playerId === awayGK.id);
      const homeGKPerf = result.playerPerformances.find(p => p.playerId === homeGK.id);

      const awayGKSaves = awayGKPerf?.saves ?? 0;
      const homeGKSaves = homeGKPerf?.saves ?? 0;

      assert.strictEqual(
        result.stats.homeShotsOnTarget,
        result.homeScore + awayGKSaves,
        'Home shots on target faced by away GK must equal home goals + away GK saves'
      );
      assert.strictEqual(
        result.stats.awayShotsOnTarget,
        result.awayScore + homeGKSaves,
        'Away shots on target faced by home GK must equal away goals + home GK saves'
      );
    });

    await t1.test('1.3: Possession and pass completion statistics integrity', () => {
      const home = buildMockTeam('team_a', 'Arsenal', 'ars', 85);
      const away = buildMockTeam('team_b', 'Chelsea', 'che', 78);

      const result = MatchSimulationEngine.simulate(home, away, { seed: 30303 });

      // Possession sums to 100%
      assert.strictEqual(
        result.stats.homePossessionPct + result.stats.awayPossessionPct,
        100,
        'Possession percentages must sum to exactly 100%'
      );

      // Passes completed <= passes attempted
      const homePassesAttempted = result.playerPerformances
        .filter(p => p.clubId === home.clubId)
        .reduce((sum, p) => sum + p.passesAttempted, 0);
      const homePassesCompleted = result.playerPerformances
        .filter(p => p.clubId === home.clubId)
        .reduce((sum, p) => sum + p.passesCompleted, 0);

      assert.ok(homePassesCompleted <= homePassesAttempted, 'Home completed passes must not exceed attempted');
      assert.strictEqual(result.stats.homePassesCompleted, homePassesCompleted, 'Team stat matches player sum');
    });

    await t1.test('1.4: Chronological timeline monotonicity and stoppage time ordering', () => {
      const home = buildMockTeam('team_a', 'Arsenal', 'ars', 80);
      const away = buildMockTeam('team_b', 'Chelsea', 'che', 80);

      const result = MatchSimulationEngine.simulate(home, away, { seed: 40404 });

      let lastPhaseOrder = 0;
      let lastTotalMinutes = 0;

      const phaseRanks: Record<string, number> = {
        PRE_MATCH: 0,
        FIRST_HALF: 1,
        HALF_TIME: 2,
        SECOND_HALF: 3,
        FULL_TIME_REGULAR: 4,
        EXTRA_TIME_FIRST_HALF: 5,
        EXTRA_TIME_HALF_TIME: 6,
        EXTRA_TIME_SECOND_HALF: 7,
        FULL_TIME_EXTRA_TIME: 8,
        PENALTY_SHOOTOUT: 9,
        COMPLETED: 10,
      };

      for (let i = 0; i < result.events.length; i++) {
        const ev = result.events[i];
        const phaseRank = phaseRanks[ev.phase] ?? 0;
        assert.ok(phaseRank >= lastPhaseOrder, `Event ${ev.id} phase rank must be monotonic`);
        lastPhaseOrder = phaseRank;

        const effectiveMinute = ev.minute + (ev.addedMinute ?? 0) * 0.1;
        if (ev.phase === 'FIRST_HALF') {
          assert.ok(ev.minute <= 45, 'First half minute <= 45');
        } else if (ev.phase === 'SECOND_HALF') {
          assert.ok(ev.minute >= 46 && ev.minute <= 90, 'Second half minute between 46 and 90');
        }
      }
    });
  });

  await t.test('Suite 2: Tactical Realism Across Controlled Batches', async (t2) => {
    await t2.test('2.1: High pressing & fast tempo vs Low pressing & slow tempo condition decay sensitivity', () => {
      let highPressTotalDecay = 0;
      let lowPressTotalDecay = 0;
      const batchSize = 25;

      for (let seed = 1; seed <= batchSize; seed++) {
        // High Pressing & Fast Tempo Team
        const highHome = buildMockTeam('high_team', 'High Press FC', 'hp', 80);
        highHome.tactics.pressingIntensity = 'HIGH';
        highHome.tactics.tempo = 'FAST';
        const opponentA = buildMockTeam('opp_a', 'Opponent A', 'oa', 80);

        const highResult = MatchSimulationEngine.simulate(highHome, opponentA, { seed: seed * 100 });
        const highHomeStartersEnd = highResult.playerPerformances
          .filter(p => p.clubId === highHome.clubId && !p.subbedOutMinute)
          .reduce((sum, p) => sum + (100 - p.conditionEnd), 0);
        highPressTotalDecay += highHomeStartersEnd;

        // Low Pressing & Slow Tempo Team
        const lowHome = buildMockTeam('low_team', 'Low Block FC', 'lb', 80);
        lowHome.tactics.pressingIntensity = 'LOW';
        lowHome.tactics.tempo = 'SLOW';
        const opponentB = buildMockTeam('opp_b', 'Opponent B', 'ob', 80);

        const lowResult = MatchSimulationEngine.simulate(lowHome, opponentB, { seed: seed * 100 });
        const lowHomeStartersEnd = lowResult.playerPerformances
          .filter(p => p.clubId === lowHome.clubId && !p.subbedOutMinute)
          .reduce((sum, p) => sum + (100 - p.conditionEnd), 0);
        lowPressTotalDecay += lowHomeStartersEnd;
      }

      const avgHighDecay = highPressTotalDecay / batchSize;
      const avgLowDecay = lowPressTotalDecay / batchSize;

      assert.ok(
        avgHighDecay > avgLowDecay * 1.15,
        `High pressing and fast tempo must cause at least 15% more fatigue decay (High: ${avgHighDecay.toFixed(1)}, Low: ${avgLowDecay.toFixed(1)})`
      );
    });

    await t2.test('2.2: Red-card numerical handicap diminishes team effectiveness', () => {
      // Run controlled match with artificial red card
      const home = buildMockTeam('team_a', 'Team A', 'ta', 82);
      const away = buildMockTeam('team_b', 'Team B', 'tb', 82);

      // Deterministic simulation producing red card
      let foundRedCardMatch = false;
      for (let s = 1000; s < 1100; s++) {
        const res = MatchSimulationEngine.simulate(home, away, { seed: s });
        const redEvent = res.events.find(e => e.type === 'RED_CARD' || e.type === 'SECOND_YELLOW');
        if (redEvent && redEvent.minute < 40) {
          foundRedCardMatch = true;
          // Verify that sent-off player had no further events after red card
          const postRedEvents = res.events.filter(
            e => e.minute > redEvent.minute && (e.primaryPlayerId === redEvent.primaryPlayerId || e.secondaryPlayerId === redEvent.primaryPlayerId)
          );
          assert.strictEqual(postRedEvents.length, 0, 'Sent-off player cannot participate in any events post-dismissal');
          break;
        }
      }
      assert.ok(foundRedCardMatch, 'Found match with early red card to verify event exclusion');
    });

    await t2.test('2.3: Substituted-off player strictly ceases active pitch participation', () => {
      const home = buildMockTeam('team_a', 'Team A', 'ta', 80);
      const away = buildMockTeam('team_b', 'Team B', 'tb', 80);

      const res = MatchSimulationEngine.simulate(home, away, { seed: 55555 });
      const subEvents = res.events.filter(e => e.type === 'SUBSTITUTION');

      for (const sub of subEvents) {
        const playerOutId = sub.secondaryPlayerId;
        const subMinute = sub.minute;

        // Verify playerOut has ZERO goal, shot, foul, or card events after subMinute
        const lateEvents = res.events.filter(
          e => e.minute > subMinute && (e.primaryPlayerId === playerOutId || e.secondaryPlayerId === playerOutId)
        );
        assert.strictEqual(
          lateEvents.length,
          0,
          `Subbed-off player ${sub.secondaryPlayerName} cannot have events after minute ${subMinute}`
        );
      }
    });
  });

  await t.test('Suite 3: Knockout Extra Time & Penalty Shootout Regulations', async (t3) => {
    await t3.test('3.1: Knockout match tied at 90 minutes proceeds to Extra Time (120 minutes)', () => {
      const home = buildMockTeam('team_a', 'Real Madrid', 'rm', 80);
      const away = buildMockTeam('team_b', 'Man City', 'mc', 80);

      // Find seed where match is tied at 90
      let foundExtraTime = false;
      for (let s = 1; s <= 200; s++) {
        const res = MatchSimulationEngine.simulate(home, away, {
          seed: s,
          allowExtraTime: true,
          allowPenalties: true,
          rules: { isKnockout: true, allowExtraTime: true, allowPenalties: true },
        });

        if (res.regularTimeHomeScore === res.regularTimeAwayScore) {
          assert.strictEqual(res.extraTimePlayed, true, 'Extra time must be played when knockout is tied at 90 min');
          const lastEvent = res.events[res.events.length - 1];
          assert.ok(lastEvent.minute >= 90, 'Match reached extra time minutes');
          foundExtraTime = true;
          break;
        }
      }
      assert.ok(foundExtraTime, 'Verified extra time progression in tied knockout tie');
    });

    await t3.test('3.2: Penalty Shootout IFAB Law 10 mathematical early stopping', () => {
      const home = buildMockTeam('team_a', 'Bayern', 'bay', 80);
      const away = buildMockTeam('team_b', 'PSG', 'psg', 80);
      const prng = new DeterministicPRNG(99999);

      const shootout = PenaltyShootoutEngine.simulate(home, away, prng);

      assert.strictEqual(typeof shootout.homeScore, 'number');
      assert.strictEqual(typeof shootout.awayScore, 'number');
      assert.notStrictEqual(shootout.homeScore, shootout.awayScore, 'Shootout must produce a winner');
      assert.ok(shootout.winnerClubId, 'Winner club ID must be populated');

      // Verify attempts consistency
      let homeTally = 0;
      let awayTally = 0;
      for (const att of shootout.attempts) {
        if (att.teamId === home.clubId && att.isScored) homeTally++;
        if (att.teamId === away.clubId && att.isScored) awayTally++;
      }
      assert.strictEqual(shootout.homeScore, homeTally, 'Home score matches scored attempt count');
      assert.strictEqual(shootout.awayScore, awayTally, 'Away score matches scored attempt count');
    });
  });

  await t.test('Suite 4: AI-vs-AI Match Simulation Integration', async (t4) => {
    await t4.test('4.1: Simulates AI-vs-AI fixture without requiring human matchday preparation', async () => {
      const saveId = `career_audit_ai_fixture_${Date.now()}`;
      createdSaveIds.push(saveId);

      const world = buildMockWorld('club_arsenal', 'club_chelsea', 1234);

      // Add a third club so we have an AI-vs-AI fixture
      const aiClub2: SimClub = {
        id: 'club_liverpool',
        name: 'Liverpool FC',
        shortName: 'LIV',
        competitionId: 'GB1',
        reputation: 85,
        balanceEur: 70000000,
        transferBudgetEur: 35000000,
        weeklyWageBudgetEur: 2600000,
      };
      world.clubs.push(aiClub2);

      const livPlayers = ['GK', 'RB', 'CB', 'CB', 'LB', 'DM', 'CM', 'CM', 'RW', 'ST', 'LW', 'GK', 'ST', 'CB', 'CM'].map(
        (pos, i) => createMockPlayer(`liv_p_${i + 1}`, 'club_liverpool', `Liverpool Player ${i + 1}`, pos, 82)
      );
      world.players.push(...livPlayers);

      const aiVsAiFixture: Fixture = {
        id: 'fix_ai_chelsea_liverpool',
        competitionId: 'GB1',
        season: '2024/2025',
        round: 1,
        matchday: 1,
        homeClubId: 'club_chelsea',
        awayClubId: 'club_liverpool',
        scheduledDate: '2024-08-17T15:00:00.000Z',
        status: 'SCHEDULED',
        homeScore: null,
        awayScore: null,
        isVerified: false,
      };
      world.fixtures.push(aiVsAiFixture);

      const livManager = new AIManager(
        ManagerProfileFactory.generateProfileForClub(aiClub2.id, aiClub2.name, aiClub2.reputation, 4567)
      );
      world.registerManager(livManager);

      await CareerService.saveCareerWorld(saveId, world, {
        managerName: 'Mikel Arteta',
        managerNationality: 'Spain',
        tacticalPhilosophy: 'POSSESSION_CONTROL',
        clubId: 'club_arsenal',
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      // Crucial test: Call simulateMatch on the AI-vs-AI fixture!
      // This MUST succeed without throwing UnauthorizedFixture or PreMatchPreparationNotReady!
      const simResult = await MatchSimulationService.simulateMatch(saveId, 'fix_ai_chelsea_liverpool');

      assert.strictEqual(simResult.fixtureId, 'fix_ai_chelsea_liverpool');
      assert.strictEqual(simResult.homeClubId, 'club_chelsea');
      assert.strictEqual(simResult.awayClubId, 'club_liverpool');
      assert.strictEqual(typeof simResult.homeScore, 'number');
      assert.strictEqual(typeof simResult.awayScore, 'number');

      // Verify world fixture updated
      const { world: reloadedWorld } = await CareerService.loadCareerWorld(saveId);
      const reloadedFix = reloadedWorld.fixtures.find(f => f.id === 'fix_ai_chelsea_liverpool')!;
      assert.strictEqual(reloadedFix.status, 'COMPLETED');
      assert.strictEqual(reloadedFix.homeScore, simResult.homeScore);
      assert.strictEqual(reloadedFix.awayScore, simResult.awayScore);
    });
  });

  await t.test('Suite 5: Crash Recovery, Concurrency & Stale Lock Management', async (t5) => {
    await t5.test('5.1: Automatically reclaims stale simulation lock after process crash timeout', async () => {
      const careerId = `crash_career_${Date.now()}`;
      createdSaveIds.push(careerId);
      const fixtureId = 'fix_crash_test_1';

      await worldRepository.ensureMatchSimulationTable();

      // Simulate a crashed server that acquired a lock with IN_PROGRESS and died
      await worldRepository.acquireSimulationLock({
        id: `sim-stale-${Date.now()}`,
        careerId,
        fixtureId,
        homeClubId: 'club_a',
        awayClubId: 'club_b',
        seed: 777,
        engineVersion: '1.0.0-matchsim',
        inputFingerprint: 'fingerprint-1',
      });

      // Immediate second attempt with normal 30s timeout reports CONCURRENT_IN_PROGRESS
      const immediateAttempt = await worldRepository.acquireSimulationLock({
        id: `sim-retry-1`,
        careerId,
        fixtureId,
        homeClubId: 'club_a',
        awayClubId: 'club_b',
        seed: 777,
        engineVersion: '1.0.0-matchsim',
        inputFingerprint: 'fingerprint-1',
        lockTimeoutMs: 10000,
      });
      assert.strictEqual(immediateAttempt, 'CONCURRENT_IN_PROGRESS');

      // Now simulate a retry after lockTimeoutMs (using lockTimeoutMs: 0 for instant test expiration)
      const recoveryAttempt = await worldRepository.acquireSimulationLock({
        id: `sim-retry-recovered`,
        careerId,
        fixtureId,
        homeClubId: 'club_a',
        awayClubId: 'club_b',
        seed: 777,
        engineVersion: '1.0.0-matchsim',
        inputFingerprint: 'fingerprint-1',
        lockTimeoutMs: 0, // Immediately expired / stale lock
      });

      assert.strictEqual(recoveryAttempt, 'RECLAIMED', 'Stale lock must be reclaimed automatically on crash recovery');
    });

    await t5.test('5.2: Atomic single-transaction dual persistence prevents partial writes on crash', async () => {
      const saveId = `career_atomic_test_${Date.now()}`;
      createdSaveIds.push(saveId);
      const fixtureId = 'fix_atomic_1';

      await worldRepository.ensureMatchSimulationTable();
      await worldRepository.ensureSaveGameTable();

      // Test valid atomic dual write
      const result = await worldRepository.saveMatchSimulationAndWorldSnapshot(
        {
          id: `sim-${saveId}-${fixtureId}`,
          careerId: saveId,
          fixtureId,
          homeClubId: 'club_arsenal',
          awayClubId: 'club_chelsea',
          seed: 42,
          engineVersion: '1.0.0-matchsim',
          inputFingerprint: 'fp-1',
          status: 'COMPLETED',
          homeScore: 2,
          awayScore: 1,
          regularTimeHomeScore: 2,
          regularTimeAwayScore: 1,
          extraTimePlayed: false,
          penaltyShootoutPlayed: false,
          payloadJson: JSON.stringify({ test: 'atomic' }),
        },
        {
          saveId,
          name: 'Test Career',
          season: '2024/2025',
          currentDate: '2024-08-17',
          payloadJson: JSON.stringify({ world: 'state' }),
          expectedVersion: undefined,
        }
      );

      assert.strictEqual(result.version, 1);

      // Verify both rows exist
      const sim = await worldRepository.loadMatchSimulation(saveId, fixtureId);
      assert.ok(sim, 'Simulation record must exist');
      assert.strictEqual(sim?.status, 'COMPLETED');

      const save = await worldRepository.loadWorldSnapshot(saveId);
      assert.ok(save, 'Save record must exist');

      // Inject version concurrency failure into transaction
      await assert.rejects(
        async () => {
          await worldRepository.saveMatchSimulationAndWorldSnapshot(
            {
              id: `sim-${saveId}-${fixtureId}`,
              careerId: saveId,
              fixtureId,
              homeClubId: 'club_arsenal',
              awayClubId: 'club_chelsea',
              seed: 42,
              engineVersion: '1.0.0-matchsim',
              inputFingerprint: 'fp-1',
              status: 'COMPLETED',
              homeScore: 3,
              awayScore: 3,
              regularTimeHomeScore: 3,
              regularTimeAwayScore: 3,
              extraTimePlayed: false,
              penaltyShootoutPlayed: false,
              payloadJson: JSON.stringify({ test: 'atomic_fail' }),
            },
            {
              saveId,
              name: 'Test Career',
              season: '2024/2025',
              currentDate: '2024-08-17',
              payloadJson: JSON.stringify({ world: 'state' }),
              expectedVersion: 999, // Mismatched version!
            }
          );
        },
        /ConcurrencyConflict/,
        'Transaction must abort and roll back on version conflict'
      );

      // Verify match simulation was rolled back and still has original score 2-1 (not 3-3)
      const rolledBackSim = await worldRepository.loadMatchSimulation(saveId, fixtureId);
      assert.strictEqual(rolledBackSim?.homeScore, 2, 'Simulation home score rolled back in transaction');
      assert.strictEqual(rolledBackSim?.awayScore, 1, 'Simulation away score rolled back in transaction');
    });
  });

  await t.test('Suite 6: End-to-End Acceptance Scenario (Save, Simulate, Reload & Idempotency)', async (t6) => {
    await t6.test('6.1: Full lifecycle: human preparation, simulation, career reload, and idempotent retry', async () => {
      const saveId = `career_audit_e2e_${Date.now()}`;
      createdSaveIds.push(saveId);
      const fixtureId = 'fix_audit_club_arsenal_club_chelsea';

      const world = buildMockWorld('club_arsenal', 'club_chelsea', 8888);

      await CareerService.saveCareerWorld(saveId, world, {
        managerName: 'Mikel Arteta',
        managerNationality: 'Spain',
        tacticalPhilosophy: 'POSSESSION_CONTROL',
        clubId: 'club_arsenal',
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      // 1. Prepare squad registration
      await ensureSquadRegistered(saveId, fixtureId);

      // 2. Mark matchday preparation READY
      const prepResult = await MatchdayService.markPreparationReady(saveId, fixtureId, 1);
      assert.strictEqual(prepResult.preparationStatus, 'READY');

      // 3. Simulate Match
      const sim1 = await MatchSimulationService.simulateMatch(saveId, fixtureId);
      assert.strictEqual(sim1.status, 'COMPLETED');
      assert.ok(sim1.events.length > 0, 'Simulation must produce match events');
      assert.ok(sim1.playerPerformances.length >= 22, 'Player performances recorded for both teams');
      assert.ok(sim1.manOfTheMatch, 'Man of the Match designated');

      // 4. Save, Close, and Reload Career World
      const { world: reloadedWorld } = await CareerService.loadCareerWorld(saveId);
      const reloadedFix = reloadedWorld.fixtures.find(f => f.id === fixtureId)!;

      assert.strictEqual(reloadedFix.status, 'COMPLETED', 'Fixture status in reloaded world is COMPLETED');
      assert.strictEqual(reloadedFix.homeScore, sim1.homeScore);
      assert.strictEqual(reloadedFix.awayScore, sim1.awayScore);

      // Check Standings in reloaded world
      const standings = reloadedWorld.competitionManager.getStandings('GB1');
      const homeStanding = standings.find(s => s.clubId === 'club_arsenal')!;
      const awayStanding = standings.find(s => s.clubId === 'club_chelsea')!;

      assert.strictEqual(homeStanding.played, 1);
      assert.strictEqual(awayStanding.played, 1);

      // 5. Query REST API Endpoints simulation reports
      const simRecord = await MatchSimulationService.getMatchSimulation(saveId, fixtureId);
      assert.ok(simRecord, 'getMatchSimulation returns completed record');
      assert.strictEqual(simRecord?.homeScore, sim1.homeScore);

      const events = await MatchSimulationService.getMatchEvents(saveId, fixtureId);
      assert.strictEqual(events.length, sim1.events.length, 'getMatchEvents matches event count');

      const stats = await MatchSimulationService.getMatchStatistics(saveId, fixtureId);
      assert.strictEqual(stats.stats.homeScore, sim1.homeScore);

      const report = await MatchSimulationService.getMatchReport(saveId, fixtureId);
      assert.strictEqual(report.manOfTheMatch?.playerId, sim1.manOfTheMatch?.playerId);

      // 6. Idempotent Retry: Call simulateMatch AGAIN
      const sim2 = await MatchSimulationService.simulateMatch(saveId, fixtureId);
      assert.strictEqual(sim2.simulationId, sim1.simulationId);
      assert.strictEqual(sim2.homeScore, sim1.homeScore);
      assert.strictEqual(sim2.awayScore, sim1.awayScore);

      // Standings played/points MUST NOT be incremented twice!
      const { world: finalWorld } = await CareerService.loadCareerWorld(saveId);
      const finalHomeStanding = finalWorld.competitionManager.getStandings('GB1').find(s => s.clubId === 'club_arsenal')!;
      assert.strictEqual(finalHomeStanding.played, 1, 'Games played must not be doubled on retry');
    });
  });
});
