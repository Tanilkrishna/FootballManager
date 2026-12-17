import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FootballWorld,
  RegistrationEngine,
  PreMatchValidator,
  SquadSelector,
} from '../dist/index.js';
import type { PlayerAttributes, SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

function makeAttrs(base: number = 68): PlayerAttributes {
  return {
    ballControl: base,
    crossing: base,
    curve: base,
    dribbling: base,
    finishing: base,
    freeKickAccuracy: base,
    headingAccuracy: base,
    longPassing: base,
    longShots: base,
    marking: base,
    penalties: base,
    shortPassing: base,
    shotPower: base,
    slidingTackle: base,
    standingTackle: base,
    volleys: base,
    aggression: base,
    anticipation: base,
    composure: base,
    concentration: base,
    decisions: base,
    determination: base,
    flair: base,
    leadership: base,
    offTheBall: base,
    positioning: base,
    teamwork: base,
    vision: base,
    workRateAttacking: base,
    workRateDefending: base,
    acceleration: base,
    agility: base,
    balance: base,
    jumpingReach: base,
    naturalFitness: 70,
    pace: base,
    stamina: base,
    strength: base,
    gkDiving: base,
    gkHandling: base,
    gkKicking: base,
    gkPositioning: base,
    gkReflexes: base,
    gkOneOnOnes: base,
    injuryProneness: 20,
    consistency: 70,
    bigMatchTemperament: 70,
    controversy: 20,
    ambition: 70,
    loyalty: 70,
  };
}

function makeComps(): SimCompetition[] {
  return [
    {
      id: 'FR1',
      name: 'Ligue 1',
      code: 'FR1',
      country: 'France',
      tier: 1,
      reputation: 82,
      format: 'LEAGUE',
      teamsCount: 2,
      relegationSlots: 0,
      promotionSlots: 0,
      continentalSlots: 0,
      active: true,
      rules: {
        pointsForWin: 3,
        pointsForDraw: 1,
        pointsForLoss: 0,
        tieBreakers: ['GOAL_DIFFERENCE'],
        relegationSlots: 0,
        promotionSlots: 0,
      },
    },
  ];
}

function makeClubs(): SimClub[] {
  return [
    {
      id: 'c1',
      name: 'Paris FC',
      shortName: 'PFC',
      competitionId: 'FR1',
      reputation: 80,
      primaryColor: '#FFF',
      secondaryColor: '#000',
      balanceEur: 20_000_000,
      transferBudgetEur: 5_000_000,
      weeklyWageBudgetEur: 250_000,
    },
    {
      id: 'c2',
      name: 'Lyon FC',
      shortName: 'LYO',
      competitionId: 'FR1',
      reputation: 78,
      primaryColor: '#FFF',
      secondaryColor: '#000',
      balanceEur: 18_000_000,
      transferBudgetEur: 4_000_000,
      weeklyWageBudgetEur: 220_000,
    },
  ];
}

function makeSquad(clubId: string, count: number, nationality: string = 'France'): SimPlayer[] {
  const out: SimPlayer[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      id: `${clubId}_p${i}`,
      clubId,
      name: `${clubId} Player ${i}`,
      primaryPosition: i === 0 || i === 1 ? 'GK' : i <= 6 ? 'CB' : i <= 12 ? 'CM' : 'ST',
      overallRating: 72 - (i % 10),
      potentialRating: 78,
      condition: 100,
      attributes: makeAttrs(70),
      wageWeeklyEur: 3_000,
      marketValueEur: 500_000,
      nationality,
      trainedInCountry: nationality,
      dateOfBirth: i >= count - 3 ? '2005-04-12' : '1997-06-15', // last 3 are U21 exempt
    });
  }
  return out;
}

test('S6-1: Authoritative eligibility pool excludes injured, suspended, retired, and unregistered senior players', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  // c1 has 30 players -> > 25 senior limit so some low-rated seniors are unregistered
  const players = [...makeSquad('c1', 30), ...makeSquad('c2', 18)];
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 601,
    initializationProfile: 'autonomous',
  });

  // Mark one registered senior injured, one suspended, one retired
  const c1Players = world.players.filter((p) => p.clubId === 'c1');
  c1Players[0].isInjured = true;
  c1Players[0].injuryDaysRemaining = 10;
  c1Players[2].isSuspended = true;
  c1Players[2].suspensionMatchesRemaining = 1;
  c1Players[3].isRetired = true;

  const eligible = world.getEligiblePlayersForMatch('c1', 'FR1', '2024/2025', '2024-08-18');
  const eligibleIds = new Set(eligible.map((p) => p.id));

  assert.equal(eligibleIds.has(c1Players[0].id), false, 'Injured player must be excluded');
  assert.equal(eligibleIds.has(c1Players[2].id), false, 'Suspended player must be excluded');
  assert.equal(eligibleIds.has(c1Players[3].id), false, 'Retired player must be excluded');

  // Every player in eligible pool must pass RegistrationEngine.isPlayerEligible
  for (const p of eligible) {
    const reg = world.transferMarket.registrations.isPlayerEligible('FR1', '2024/2025', 'c1', p, '2024-08-18');
    assert.equal(reg.eligible, true, `Eligible pool player ${p.id} must be competition-eligible`);
  }
});

test('S6-2: Production simulation blocks insufficient squads without synthesizing temporary _gen_ players', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  // c1 has only 6 players (< 11), c2 has 16
  const players = [...makeSquad('c1', 6), ...makeSquad('c2', 16)];
  const fixtures = [
    {
      id: 'fix_short',
      competitionId: 'FR1',
      season: '2024/2025',
      round: 1,
      homeClubId: 'c1',
      awayClubId: 'c2',
      scheduledDate: '2024-08-17',
      status: 'SCHEDULED' as const,
      isVerified: true,
    },
  ];
  const world = new FootballWorld(comps, clubs, players, fixtures, {
    seed: 602,
    initializationProfile: 'autonomous',
  });

  await world.advanceDay();

  assert.equal(world.fallbackMatchesCount, 0, 'No synthetic fallback matches allowed in production');
  assert.equal(world.fallbackPlayersSynthesized, 0, 'Zero temporary players synthesized');
  assert.equal(world.blockedFixtures.length, 1, 'Insufficient squad fixture must be recorded as blocked');
  assert.ok(
    fixtures[0].status === 'POSTPONED' ||
      (fixtures[0].status === 'SCHEDULED' && (fixtures[0] as any).rescheduledCount === 1),
    'Blocked fixture must be postponed or rescheduled with postponedReason'
  );
  assert.ok(fixtures[0].postponedReason?.includes('INSUFFICIENT_ELIGIBLE_SQUAD'));
});

test('S6-3: Season transition auto-registers AI clubs for nextSeason while preserving human manual control', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = [...makeSquad('c1', 20), ...makeSquad('c2', 20)];
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 603,
    initializationProfile: 'autonomous',
    humanClubs: ['c1'],
  });

  const res = world.transitionSeason('2024/2025', '2025/2026');
  assert.equal(res.skippedReason, undefined);

  const c2RegNext = world.transferMarket.registrations.getRegistration('FR1', '2025/2026', 'c2');
  const c1RegNext = world.transferMarket.registrations.getRegistration('FR1', '2025/2026', 'c1');
  assert.ok(c2RegNext, 'AI club c2 must be auto-registered for 2025/2026');
  assert.equal(c1RegNext, undefined, 'Human club c1 must not be auto-registered without manager action');
});

test('S6-4: FR1 homegrown uses France and PreMatchValidator passes on eligible selection', () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = [...makeSquad('c1', 28, 'France'), ...makeSquad('c2', 20, 'France')];
  const fixtures = [
    {
      id: 'fix_fr1',
      competitionId: 'FR1',
      season: '2024/2025',
      round: 1,
      homeClubId: 'c1',
      awayClubId: 'c2',
      scheduledDate: '2024-08-18',
      status: 'SCHEDULED' as const,
      isVerified: true,
    },
  ];
  const world = new FootballWorld(comps, clubs, players, fixtures, {
    seed: 604,
    initializationProfile: 'career',
    humanClubs: ['c1'],
  });

  const reg = world.transferMarket.registrations.getRegistration('FR1', '2024/2025', 'c1')!;
  assert.ok(reg.homegrownPlayerIds.length >= 8, 'FR1 must classify French players as homegrown');

  const eligible = world.getEligiblePlayersForMatch('c1', 'FR1', '2024/2025', '2024-08-18');
  const sel = SquadSelector.selectSquad(eligible, '4-3-3', world.getManager('c1')!.profile);
  const slots = SquadSelector.getFormationSlots('4-3-3');

  const validation = PreMatchValidator.validate({
    saveId: 'save_test',
    world,
    fixtureId: 'fix_fr1',
    clubId: 'c1',
    preparation: {
      id: 'prep_save_test_fix_fr1',
      careerId: 'save_test',
      fixtureId: 'fix_fr1',
      clubId: 'c1',
      opponentClubId: 'c2',
      formationId: '4-3-3',
      startingXI: sel.starters.map((p, idx) => ({
        slotId: slots[idx]?.slotId || `slot_${idx}`,
        assignedPosition: slots[idx]?.position || p.primaryPosition,
        sector: 'MID',
        playerId: p.id,
        playerName: p.name,
        role: 'Standard',
        condition: p.condition,
      })),
      substitutePlayerIds: sel.substitutes.slice(0, 7).map((p) => p.id),
      captainId: sel.starters[0].id,
      viceCaptainId: sel.starters[1].id,
      teamInstructions: {
        formation: '4-3-3',
        mentality: 'BALANCED',
        tempo: 'NORMAL',
        pressingIntensity: 'BALANCED',
      },
      playerInstructions: {},
      oppositionInstructions: {},
      opponentBriefing: {} as any,
      availabilitySnapshot: {} as any,
      validationResults: { valid: true, errors: [], warnings: [], checks: [], checkedAt: '', preparationVersion: 1 },
      preparationStatus: 'DRAFT',
      createdAt: '',
      updatedAt: '',
      version: 1,
    },
  });

  assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join('; ')}`);
});
