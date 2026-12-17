import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FootballWorld,
  RoundRobinGenerator,
  SeasonCalendar,
  PromiseEngine,
  InteractionEngine,
  LegacyAchievementsEngine,
} from '../dist/index.js';
import type { SimCompetition, SimClub, SimPlayer } from '../dist/index.js';

function createHumanCareerWorld(seed = 2026) {
  const comp: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
    country: 'England',
    tier: 1,
    reputation: 90,
    format: 'LEAGUE',
    teamsCount: 10,
    relegationSlots: 2,
    promotionSlots: 0,
    continentalSlots: 4,
    active: true,
  };
  const clubs: SimClub[] = Array.from({ length: 10 }, (_, i) => ({
    id: `c_${i + 1}`,
    name: `Club ${i + 1}`,
    shortName: `C${i + 1}`,
    competitionId: 'GB1',
    reputation: i === 0 ? 84 : 68 + (i % 5) * 4,
    balanceEur: 35_000_000,
    transferBudgetEur: 15_000_000,
    weeklyWageBudgetEur: 700_000,
  }));
  const players: SimPlayer[] = [];
  const posList = ['GK', 'GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'CM', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM', 'ST', 'LB', 'RB', 'GK', 'CM'] as const;
  for (const club of clubs) {
    for (let j = 0; j < posList.length; j++) {
      players.push({
        id: `${club.id}_p_${j + 1}`,
        name: `${club.shortName} Player ${j + 1}`,
        primaryPosition: posList[j],
        overallRating: (club.id === 'c_1' ? 79 : 71) + (j % 8),
        potentialRating: 85,
        condition: 100,
        morale: 70,
        clubId: club.id,
        age: 21 + (j % 9),
        dateOfBirth: `${2003 - (j % 9)}-04-10`,
        wageWeeklyEur: 12000,
        attributes: {
          ballControl: 72, crossing: 72, curve: 70, dribbling: 72, finishing: 72,
          freeKickAccuracy: 70, headingAccuracy: 70, longPassing: 72, longShots: 70,
          marking: 72, penalties: 70, shortPassing: 74, shotPower: 72,
          slidingTackle: 70, standingTackle: 70, volleys: 70,
          aggression: 65, anticipation: 72, composure: 72, concentration: 72,
          decisions: 72, determination: 75, flair: 70, leadership: 68,
          offTheBall: 72, positioning: 72, teamwork: 75, vision: 72,
          workRateAttacking: 72, workRateDefending: 72,
          acceleration: 72, agility: 72, balance: 72, jumpingReach: 72,
          naturalFitness: 75, pace: 72, stamina: 75, strength: 72,
          gkDiving: posList[j] === 'GK' ? 76 : 10,
          gkHandling: posList[j] === 'GK' ? 76 : 10,
          gkKicking: posList[j] === 'GK' ? 72 : 10,
          gkPositioning: posList[j] === 'GK' ? 76 : 10,
          gkReflexes: posList[j] === 'GK' ? 76 : 10,
          gkOneOnOnes: posList[j] === 'GK' ? 74 : 10,
          injuryProneness: 20, consistency: 74, bigMatchTemperament: 72,
          controversy: 20, ambition: 72, loyalty: 72,
        },
      });
    }
  }
  const calendar = new SeasonCalendar('2024/2025');
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin(
    'GB1', '2024/2025', clubs.map((c) => c.id), calendar, { seed }
  );
  const world = new FootballWorld([comp], clubs, players, fixtures, {
    seed,
    initialDate: new Date(Date.UTC(2024, 7, 1)),
    initialSeason: '2024/2025',
    initializationProfile: 'career',
    humanClubs: ['c_1'],
    difficultyLevel: 'NORMAL',
  });
  return world;
}

test('S10.C5 Human-Controlled Multi-Season Career Verification (3 seasons)', async () => {
  const world = createHumanCareerWorld(2026);
  const career = world.getOrHydrateCareerState({
    managerName: 'Closure Human Boss',
    managerNationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: 'c_1',
  });

  // Issue a playing-time promise & execute a manager interaction in Season 1
  const targetPlayer = world.players.find((p) => p.clubId === 'c_1' && p.primaryPosition !== 'GK')!;
  assert.ok(targetPlayer);

  if (!career.promises) career.promises = [];
  const { created, promise } = PromiseEngine.createPromise({
    promises: career.promises,
    playerId: targetPlayer.id,
    clubId: 'c_1',
    type: 'PLAYING_TIME',
    createdDate: '2024-08-05',
    durationDays: 45,
    targetValue: 3,
  });
  assert.equal(created, true);

  if (!career.managerPlayerRelationships) career.managerPlayerRelationships = {};
  const rel = InteractionEngine.ensureRelationship(career.managerPlayerRelationships, targetPlayer.id);
  const interactionRes = InteractionEngine.executeInteraction({
    player: targetPlayer,
    relationship: rel,
    promises: career.promises,
    type: 'PRAISE_TRAINING',
    managerReputation: career.humanManager.reputation,
    currentDate: '2024-08-05',
    tenureDays: 10,
  });
  assert.equal(interactionRes.success, true);

  // Advance 50 days via advanceDay (exercising human matchdays + daily promise evaluation)
  for (let d = 0; d < 50; d++) {
    await world.advanceDay({ simulateHumanMatches: true });
  }

  // Advance 3 full seasons with human club active (simulating Season 1 & checking board, then Seasons 2 & 3)
  await world.advanceSeason();
  assert.ok(career.boardState, 'Board state must exist after Season 1');
  assert.ok(career.boardState.objectives.length >= 2, 'Board must generate objectives');
  assert.ok(
    typeof career.boardState.supporterConfidence === 'number' &&
      career.boardState.supporterConfidence >= 0 &&
      career.boardState.supporterConfidence <= 100,
    'Supporter confidence must stay in 0-100'
  );

  // Extend contract if needed so manager stays employed through Seasons 2 & 3
  if (career.activeContract) {
    career.activeContract.endDate = '2030-06-30';
  }
  await world.advanceSeason();
  await world.advanceSeason();

  const updatedCareer = world.getOrHydrateCareerState({
    managerName: 'Closure Human Boss',
    managerNationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: 'c_1',
  });
  assert.ok(updatedCareer.humanManager.reputationBreakdown, 'Manager reputation breakdown must exist');
  assert.ok((updatedCareer.careerHistory?.length ?? 0) >= 1, 'Career history must record stint');
  assert.ok((updatedCareer.careerHistory?.[0]?.matchesManaged ?? 0) >= 18, 'Manager must have managed matches in stint');
  assert.ok((updatedCareer.achievements?.length ?? 0) >= 1, 'Manager must unlock at least 1 achievement across 3 seasons');

  const hof = LegacyAchievementsEngine.computeHallOfFameSummary(
    updatedCareer.careerHistory ?? [],
    updatedCareer.achievements ?? [],
    updatedCareer.humanManager
  );
  assert.ok(hof.totalScore > 0, 'Hall of Fame totalScore must be positive');
  assert.equal(updatedCareer.promises?.some((p) => p.id === promise.id && p.status !== 'ACTIVE'), true, 'Promise must resolve after dueDate');
});
