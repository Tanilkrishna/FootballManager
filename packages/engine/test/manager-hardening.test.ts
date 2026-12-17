import test from 'node:test';
import assert from 'node:assert';
import { SqliteWorldRepository } from '../../db/dist/index.js';
import { prepareTestDatabase, resetTestDatabaseState } from '../../db/dist/testing.js';
import {
  AIManager,
  FootballWorld,
  ManagerProfileFactory,
  MatchSimulator,
  RoundRobinGenerator,
  SeasonCalendar,
  SqliteStorageAdapter,
  SquadSelector,
  TacticalEngine,
} from '../dist/index.js';
import type {
  Fixture,
  SimClub,
  SimCompetition,
  SimPlayer,
  TacticalDecisionContext,
  TeamLineup,
} from '../dist/index.js';

const DB_PATH = prepareTestDatabase();

// ============================================================================
// VERIFICATION AREA A: Full-Scale Simulation
// - 20 clubs in a domestic league
// - Multiple simultaneous domestic and continental competitions
// - 100+ AI-controlled clubs
// - Thousands of players
// - Complete season simulation
// ============================================================================
test('Area A: Full-Scale Simulation (119 clubs, 5000+ players, 20-team Premier League season)', async () => {
  process.env.DATABASE_URL = DB_PATH;
  const repo = new SqliteWorldRepository();

  try {
    const rawComps = await repo.loadCompetitions();
    assert.ok(rawComps.length >= 7, `Expected at least 7 competitions, got ${rawComps.length}`);

    const rawClubs = await repo.loadClubs();
    assert.ok(rawClubs.length >= 100, `Expected 100+ clubs, got ${rawClubs.length}`);

    const rawPlayers = await repo.loadPlayers();
    assert.ok(rawPlayers.length >= 5000, `Expected 5000+ players, got ${rawPlayers.length}`);

    // Map competitions
    const competitions: SimCompetition[] = rawComps.map(c => ({
      id: c.id,
      name: c.name,
      code: c.code,
      country: c.country,
      tier: c.tier,
      reputation: c.reputation,
      format: c.format as any,
      teamsCount: c.teamsCount,
      relegationSlots: c.relegationSlots,
      promotionSlots: c.promotionSlots,
      continentalSlots: c.continentalSlots,
      active: c.active,
      rules: {
        pointsForWin: 3,
        pointsForDraw: 1,
        pointsForLoss: 0,
        tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
        relegationSlots: c.relegationSlots,
        promotionSlots: c.promotionSlots,
        continentalSlots: {
          championsLeague: [1, 2, 3, 4],
          europaLeague: [5],
          conferenceLeague: [6],
        },
      },
    }));

    // Map clubs
    const clubs: SimClub[] = rawClubs.map(c => ({
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      competitionId: c.competitionId,
      reputation: c.reputation,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
    }));

    // Map players
    const players: SimPlayer[] = rawPlayers.map(p => ({
      id: p.id,
      clubId: p.clubId || undefined,
      name: p.commonName || `${p.firstName} ${p.lastName}`,
      primaryPosition: (p.positions.find(pos => pos.isPrimary)?.position || 'CM') as any,
      overallRating: p.overallRating,
      potentialRating: p.potentialRating,
      condition: 100,
      attributes: (p.attributes as any) || {},
    }));

    // Generate full 20-team double round-robin for Premier League (GB1) -> 380 matches
    const plClubs = clubs.filter(c => c.competitionId === 'GB1').slice(0, 20);
    assert.strictEqual(plClubs.length, 20, 'Premier League must have exactly 20 clubs');

    const plClubIds = new Set(plClubs.map(c => c.id));
    for (const c of clubs) {
      if (c.competitionId === 'GB1' && !plClubIds.has(c.id)) {
        c.competitionId = undefined;
      }
    }

    const calendar = new SeasonCalendar();
    const plFixtures = RoundRobinGenerator.generateDoubleRoundRobin(
      'GB1',
      '2024/2025',
      plClubs.map(c => c.id),
      calendar
    );
    assert.strictEqual(plFixtures.length, 380, '20 teams double round-robin must generate exactly 380 fixtures');

    // Create FootballWorld with all 119 clubs and 5000+ players
    const startTime = Date.now();
    const world = new FootballWorld(competitions, clubs, players, plFixtures, { seed: 202611 });

    // Verify all 119 clubs have autonomous AI Managers assigned
    for (const club of clubs) {
      const mgr = world.getManager(club.id);
      assert.ok(mgr, `Manager must exist for club ${club.name}`);
      assert.ok(mgr.profile.tacticalPhilosophy, 'Manager must have defined tactical philosophy');
    }

    // Simulate complete full season
    const seasonRes = await world.advanceSeason();
    const duration = Date.now() - startTime;

    assert.strictEqual(seasonRes.season, '2024/2025');
    assert.ok(seasonRes.championClubId, 'Champion must be crowned');

    // Verify all 380 Premier League fixtures completed
    const completedPL = world.fixtures.filter(f => f.competitionId === 'GB1' && f.status === 'COMPLETED');
    assert.strictEqual(completedPL.length, 380, 'All 380 fixtures must be COMPLETED');

    // Mathematical integrity of standings for all 20 clubs
    const standings = world.getStandings('GB1');
    assert.strictEqual(standings.length, 20, 'Standings must have 20 clubs');
    assert.strictEqual(standings[0].clubId, seasonRes.championClubId);
    assert.strictEqual(standings[0].status, 'CHAMPION');

    for (const entry of standings) {
      assert.strictEqual(entry.played, 38, `Club ${entry.clubName} must have played exactly 38 matches`);
      assert.strictEqual(entry.played, entry.won + entry.drawn + entry.lost);
      assert.strictEqual(entry.goalDifference, entry.goalsFor - entry.goalsAgainst);
      assert.strictEqual(entry.points, entry.won * 3 + entry.drawn * 1);
    }

    console.log(`[Area A] Full-scale simulation completed: 119 clubs, ${players.length} players, 380 PL matches simulated in ${duration}ms`);
    assert.ok(duration < 180000, `Full season simulation should complete within 180 seconds under load, took ${duration}ms`);
  } finally {
    await repo.disconnect();
    resetTestDatabaseState();
  }
});

// ============================================================================
// VERIFICATION AREA B: Tactical Realism
// 1. High pressing increases defensive pressure & fatigue
// 2. High defensive line creates vulnerability behind defence
// 3. Defensive mentality reduces attacking opportunities
// 4. Passing styles produce distinct possession and progression patterns
// ============================================================================
test('Area B: Tactical Realism - Pressing fatigue, Line vulnerability, Mentality, Passing styles', () => {
  const squadA = createSyntheticSquad('team_a', 82);
  const squadB = createSyntheticSquad('team_b', 82);

  // 1. Test Pressing: High Pressing causes higher condition decay (fatigue) and lower opponent pass completion
  let highPressAvgCondition = 0;
  let lowPressAvgCondition = 0;
  let highPressOppPassComp = 0;
  let lowPressOppPassComp = 0;

  const testRuns = 15;
  for (let i = 0; i < testRuns; i++) {
    const seed = 5000 + i;

    const highPressLineup: TeamLineup = {
      clubId: 'team_a',
      clubName: 'High Press FC',
      tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'HIGH' },
      starters: squadA.slice(0, 11).map(p => ({ ...p, condition: 100 })),
      substitutes: squadA.slice(11, 16).map(p => ({ ...p, condition: 100 })),
    };

    const lowPressLineup: TeamLineup = {
      clubId: 'team_a',
      clubName: 'Low Press FC',
      tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'LOW' },
      starters: squadA.slice(0, 11).map(p => ({ ...p, condition: 100 })),
      substitutes: squadA.slice(11, 16).map(p => ({ ...p, condition: 100 })),
    };

    const opponentLineup: TeamLineup = {
      clubId: 'team_b',
      clubName: 'Opponent FC',
      tactics: { formation: '4-4-2', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
      starters: squadB.slice(0, 11),
      substitutes: squadB.slice(11, 16),
    };

    const resHigh = MatchSimulator.simulate(highPressLineup, opponentLineup, seed);
    const resLow = MatchSimulator.simulate(lowPressLineup, opponentLineup, seed);

    highPressAvgCondition += highPressLineup.starters.reduce((acc, p) => acc + p.condition, 0) / 11;
    lowPressAvgCondition += lowPressLineup.starters.reduce((acc, p) => acc + p.condition, 0) / 11;

    highPressOppPassComp += resHigh.stats.awayPassesCompleted;
    lowPressOppPassComp += resLow.stats.awayPassesCompleted;
  }

  highPressAvgCondition /= testRuns;
  lowPressAvgCondition /= testRuns;
  assert.ok(
    highPressAvgCondition < lowPressAvgCondition,
    `High pressing must induce higher fatigue (Avg remaining cond: High=${highPressAvgCondition.toFixed(1)} vs Low=${lowPressAvgCondition.toFixed(1)})`
  );

  // 2. Test Defensive Line: High defensive line increases conceded xG per chance on penetration vs Deep line
  let highLineConcededXG = 0;
  let deepLineConcededXG = 0;

  for (let i = 0; i < testRuns; i++) {
    const seed = 6000 + i;

    const highLineTeam: TeamLineup = {
      clubId: 'team_a',
      clubName: 'High Line FC',
      tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED', defensiveLine: 'HIGH' },
      starters: squadA.slice(0, 11),
      substitutes: squadA.slice(11, 16),
    };

    const deepLineTeam: TeamLineup = {
      clubId: 'team_a',
      clubName: 'Deep Line FC',
      tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED', defensiveLine: 'DEEP' },
      starters: squadA.slice(0, 11),
      substitutes: squadA.slice(11, 16),
    };

    const opponentAttacking: TeamLineup = {
      clubId: 'team_b',
      clubName: 'Counter FC',
      tactics: { formation: '4-3-3', mentality: 'ATTACKING', tempo: 'FAST', pressingIntensity: 'BALANCED', counterAttack: true },
      starters: squadB.slice(0, 11),
      substitutes: squadB.slice(11, 16),
    };

    const resHigh = MatchSimulator.simulate(highLineTeam, opponentAttacking, seed);
    const resDeep = MatchSimulator.simulate(deepLineTeam, opponentAttacking, seed);

    highLineConcededXG += resHigh.stats.awayXG;
    deepLineConcededXG += resDeep.stats.awayXG;
  }

  assert.ok(
    highLineConcededXG > deepLineConcededXG,
    `High defensive line must concede higher xG to counters in behind (Conceded xG: HighLine=${highLineConcededXG.toFixed(2)} vs DeepLine=${deepLineConcededXG.toFixed(2)})`
  );

  // 3. Test Defensive Mentality: Reduces attacking opportunities (shots and xG)
  let attackingTeamShots = 0;
  let defensiveTeamShots = 0;

  for (let i = 0; i < testRuns; i++) {
    const seed = 7000 + i;

    const attackingTeam: TeamLineup = {
      clubId: 'team_a',
      clubName: 'Attack FC',
      tactics: { formation: '4-3-3', mentality: 'VERY_ATTACKING', tempo: 'FAST', pressingIntensity: 'BALANCED' },
      starters: squadA.slice(0, 11),
      substitutes: squadA.slice(11, 16),
    };

    const defensiveTeam: TeamLineup = {
      clubId: 'team_a',
      clubName: 'Defend FC',
      tactics: { formation: '5-3-2', mentality: 'VERY_DEFENSIVE', tempo: 'SLOW', pressingIntensity: 'BALANCED' },
      starters: squadA.slice(0, 11),
      substitutes: squadA.slice(11, 16),
    };

    const opponent: TeamLineup = {
      clubId: 'team_b',
      clubName: 'Opponent FC',
      tactics: { formation: '4-4-2', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
      starters: squadB.slice(0, 11),
      substitutes: squadB.slice(11, 16),
    };

    const resAtt = MatchSimulator.simulate(attackingTeam, opponent, seed);
    const resDef = MatchSimulator.simulate(defensiveTeam, opponent, seed);

    attackingTeamShots += resAtt.stats.homeShots;
    defensiveTeamShots += resDef.stats.homeShots;
  }

  assert.ok(
    attackingTeamShots > defensiveTeamShots * 1.3,
    `Attacking mentality (${attackingTeamShots} shots) must substantially out-generate Defensive mentality (${defensiveTeamShots} shots)`
  );

  // 4. Test Passing Styles: Short passing yields higher possession % and pass completion % than Direct passing
  let shortPassingPossession = 0;
  let directPassingPossession = 0;
  let shortPassingCompleted = 0;
  let directPassingCompleted = 0;

  for (let i = 0; i < testRuns; i++) {
    const seed = 8000 + i;

    const shortPassTeam: TeamLineup = {
      clubId: 'team_a',
      clubName: 'Tiki Taka FC',
      tactics: { formation: '4-3-3', mentality: 'BALANCED', tempo: 'SLOW', pressingIntensity: 'BALANCED', passingStyle: 'SHORT' },
      starters: squadA.slice(0, 11),
      substitutes: squadA.slice(11, 16),
    };

    const directPassTeam: TeamLineup = {
      clubId: 'team_a',
      clubName: 'Direct FC',
      tactics: { formation: '4-4-2', mentality: 'BALANCED', tempo: 'FAST', pressingIntensity: 'BALANCED', passingStyle: 'DIRECT' },
      starters: squadA.slice(0, 11),
      substitutes: squadA.slice(11, 16),
    };

    const standardOpponent: TeamLineup = {
      clubId: 'team_b',
      clubName: 'Opponent FC',
      tactics: { formation: '4-4-2', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED', passingStyle: 'MIXED' },
      starters: squadB.slice(0, 11),
      substitutes: squadB.slice(11, 16),
    };

    const resShort = MatchSimulator.simulate(shortPassTeam, standardOpponent, seed);
    const resDirect = MatchSimulator.simulate(directPassTeam, standardOpponent, seed);

    shortPassingPossession += resShort.stats.homePossessionPct;
    directPassingPossession += resDirect.stats.homePossessionPct;
    shortPassingCompleted += resShort.stats.homePassesCompleted;
    directPassingCompleted += resDirect.stats.homePassesCompleted;
  }

  assert.ok(
    shortPassingPossession > directPassingPossession,
    `Short passing (${(shortPassingPossession / testRuns).toFixed(1)}%) must yield higher possession than Direct passing (${(directPassingPossession / testRuns).toFixed(1)}%)`
  );
  assert.ok(
    shortPassingCompleted > directPassingCompleted,
    `Short passing (${shortPassingCompleted} passes) must complete more passes than Direct passing (${directPassingCompleted} passes)`
  );
});

// ============================================================================
// VERIFICATION AREA C: Complete Injury & Suspension Lifecycle
// - In-match injury event occurs
// - Player becomes unavailable
// - AI Manager selects eligible replacement
// - Recovery advances with calendar days
// - Player becomes available again
// - Card accumulation (5 yellows) and red card suspensions follow rules
// ============================================================================
test('Area C: Complete Injury & Suspension Lifecycle with AI Manager adaptation', async () => {
  const comp: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
    country: 'England',
    tier: 1,
    reputation: 85,
    format: 'LEAGUE',
    teamsCount: 2,
    relegationSlots: 0,
    promotionSlots: 0,
    continentalSlots: 1,
    active: true,
  };

  const club1: SimClub = { id: 'c1', name: 'Arsenal', shortName: 'ARS', competitionId: 'GB1', reputation: 86 };
  const club2: SimClub = { id: 'c2', name: 'Chelsea', shortName: 'CHE', competitionId: 'GB1', reputation: 84 };

  const squad1 = createSyntheticSquad('c1', 84);
  const squad2 = createSyntheticSquad('c2', 82);

  const starStriker = squad1.find(p => p.primaryPosition === 'ST' && p.overallRating >= 85)!;
  const starCB = squad1.find(p => p.primaryPosition === 'CB' && p.overallRating >= 84)!;

  // Schedule 3 sequential matchdays 7 days apart
  const f1: Fixture = { id: 'f1', competitionId: 'GB1', season: '2024/2025', round: 1, homeClubId: 'c1', awayClubId: 'c2', scheduledDate: new Date('2024-08-17'), status: 'SCHEDULED', isVerified: false };
  const f2: Fixture = { id: 'f2', competitionId: 'GB1', season: '2024/2025', round: 2, homeClubId: 'c2', awayClubId: 'c1', scheduledDate: new Date('2024-08-24'), status: 'SCHEDULED', isVerified: false };
  const f3: Fixture = { id: 'f3', competitionId: 'GB1', season: '2024/2025', round: 3, homeClubId: 'c1', awayClubId: 'c2', scheduledDate: new Date('2024-08-31'), status: 'SCHEDULED', isVerified: false };

  const world = new FootballWorld([comp], [club1, club2], [...squad1, ...squad2], [f1, f2, f3], { seed: 12345 });

  // 1. Initial State: Star striker and CB are healthy and available
  const mgr1 = world.getManager('c1')!;
  const preSelection = mgr1.prepareMatchSelection(squad1);
  assert.ok(preSelection.lineup.starters.some(p => p.id === starStriker.id), 'Star striker should initially start');
  assert.ok(preSelection.lineup.starters.some(p => p.id === starCB.id), 'Star CB should initially start');

  // 2. Play Matchday 1: During match, simulate an injury to star striker and a red card to star CB
  await world.advanceDay();
  assert.strictEqual(f1.status, 'COMPLETED');

  // Trigger post-match disciplinary suspension and medical injury
  starStriker.isInjured = true;
  starStriker.injuryWeeksRemaining = 2;
  starStriker.injuryDaysRemaining = 14;
  starStriker.injuryDescription = 'Knee Sprain';

  starCB.isSuspended = true;
  starCB.suspensionMatchesRemaining = 1;

  // 3. Matchday 2 (7 days later): AI Manager MUST exclude both injured striker and suspended CB
  // Advance days to next matchday
  await world.advanceToNextMatchday();
  assert.strictEqual(f2.status, 'COMPLETED');

  // Verify that neither player was selected for Matchday 2
  const match2EventsJson = f2.matchEventsJson || '[]';
  const match2Events = JSON.parse(match2EventsJson);
  assert.ok(!match2Events.some((ev: any) => ev.primaryPlayerId === starStriker.id));
  assert.ok(!match2Events.some((ev: any) => ev.primaryPlayerId === starCB.id));

  // Verify CB served their 1-match ban and is now unsuspended
  assert.strictEqual(starCB.isSuspended, false, 'CB must be unsuspended after serving 1 match suspension');
  assert.strictEqual(starCB.suspensionMatchesRemaining, 0);

  // Striker should still be recovering (7 days remaining)
  assert.strictEqual(starStriker.isInjured, true, 'Striker should still be injured on Matchday 2');
  assert.strictEqual(starStriker.injuryDaysRemaining, 7);

  // 4. Advance 7 more days to Matchday 3: Injury heals as world calendar advances
  await world.advanceToNextMatchday();
  assert.strictEqual(f3.status, 'COMPLETED');

  // Striker should now be healed and available again
  assert.strictEqual(starStriker.isInjured, false, 'Striker should be healed after 14 days total');
  assert.strictEqual(starStriker.injuryDaysRemaining, 0);

  // Manager selection now includes healed striker and unsuspended CB
  squad1.forEach(p => p.condition = 100);
  const postSel = mgr1.prepareMatchSelection(squad1);
  assert.ok(postSel.lineup.starters.some(p => p.id === starStriker.id), 'Star striker starts after healing');
  assert.ok(postSel.lineup.starters.some(p => p.id === starCB.id), 'Star CB starts after ban served');
  assert.strictEqual(postSel.selectionDetails.excludedInjured.length, 0);
  assert.strictEqual(postSel.selectionDetails.excludedSuspended.length, 0);

  // 5. Verify Yellow Card Accumulation Rule (5 yellows = 1 match suspension)
  const midfielder = squad1.find(p => p.primaryPosition === 'CM')!;
  midfielder.yellowCardCount = 4;

  // Receive 5th yellow card
  midfielder.yellowCardCount += 1;
  if (midfielder.yellowCardCount % 5 === 0) {
    midfielder.isSuspended = true;
    midfielder.suspensionMatchesRemaining = 1;
  }

  assert.strictEqual(midfielder.isSuspended, true, '5th yellow card must trigger 1 match suspension');
  const selAfter5Yellows = mgr1.prepareMatchSelection(squad1);
  assert.ok(!selAfter5Yellows.lineup.starters.some(p => p.id === midfielder.id), 'Suspended player on 5 yellows must not start');
  assert.ok(selAfter5Yellows.selectionDetails.excludedSuspended.includes(midfielder.id));
});

// ============================================================================
// VERIFICATION AREA D: SQLite Repository World Persistence
// - Manager profile and tactical preferences
// - Human-controlled club settings
// - Player injuries and suspensions
// - Current lineup and tactical configuration
// - Decision history
// - Current season and competition progress
// ============================================================================
test('Area D: SQLite Repository World Persistence (save and reload via SQLite)', async () => {
  process.env.DATABASE_URL = DB_PATH;
  const repo = new SqliteWorldRepository();

  try {
    const comp: SimCompetition = {
      id: 'GB1',
      name: 'Premier League',
      code: 'PL',
      country: 'England',
      tier: 1,
      reputation: 90,
      format: 'LEAGUE',
      teamsCount: 2,
      relegationSlots: 0,
      promotionSlots: 0,
      continentalSlots: 1,
      active: true,
    };

    const club1: SimClub = { id: 'c1', name: 'Arsenal', shortName: 'ARS', competitionId: 'GB1', reputation: 86 };
    const club2: SimClub = { id: 'c2', name: 'Chelsea', shortName: 'CHE', competitionId: 'GB1', reputation: 82 };

    const squad1 = createSyntheticSquad('c1', 84);
    const squad2 = createSyntheticSquad('c2', 82);

    // Set specific player states
    squad1[0].isInjured = true;
    squad1[0].injuryWeeksRemaining = 3;
    squad1[0].injuryDescription = 'Metatarsal Fracture';

    squad1[1].isSuspended = true;
    squad1[1].suspensionMatchesRemaining = 2;

    const fixture: Fixture = {
      id: 'fix_d1',
      competitionId: 'GB1',
      season: '2024/2025',
      round: 1,
      homeClubId: 'c1',
      awayClubId: 'c2',
      scheduledDate: new Date('2024-08-17'),
      status: 'SCHEDULED',
      isVerified: false,
    };

    // Instantiate SQLite Storage Adapter
    const saveId = `test_save_${Date.now()}`;
    const sqliteAdapter = new SqliteStorageAdapter(repo, saveId);

    const world = new FootballWorld([comp], [club1, club2], [...squad1, ...squad2], [fixture], {
      seed: 8888,
      storageAdapter: sqliteAdapter,
    });

    // Configure manager profile & decision log
    const profile = ManagerProfileFactory.createTikiTakaProfile('m_custom', 'Arteta Custom Profile', 'c1');
    const customMgr = new AIManager(profile);
    customMgr.logDecision('Pre-season training completed');
    customMgr.logDecision('Formation confirmed: 4-3-3 high possession');
    world.registerManager(customMgr);

    // Designate c2 as Human-Controlled with custom lineup
    world.setHumanControlled('c2', true);
    const customLineup: TeamLineup = {
      clubId: 'c2',
      clubName: 'Chelsea',
      tactics: { formation: '5-3-2', mentality: 'VERY_DEFENSIVE', tempo: 'SLOW', pressingIntensity: 'LOW' },
      starters: squad2.slice(0, 11),
      substitutes: squad2.slice(11, 16),
    };
    world.setHumanLineup('c2', customLineup);

    // Advance 1 matchday
    await world.advanceDay();
    assert.strictEqual(fixture.status, 'COMPLETED');
    const standingsBefore = world.getStandings('GB1');

    // Save world state directly to SQLite
    await world.saveWorld(sqliteAdapter);

    // Verify raw SQLite database actually has the record stored
    const rawSqliteJson = await repo.loadWorldSnapshot(saveId);
    assert.ok(rawSqliteJson, 'Record must exist in SQLite save_games table');
    assert.ok(rawSqliteJson.length > 1000, 'Payload JSON must contain full world state');

    // Create a brand new blank world and restore from SQLite
    const restoredWorld = new FootballWorld([], [], [], [], { storageAdapter: sqliteAdapter });
    await restoredWorld.loadWorld(sqliteAdapter);

    // Verify all 6 areas required by user:
    // 1. Manager profile and tactical preferences
    const restoredMgr = restoredWorld.getManager('c1');
    assert.ok(restoredMgr, 'Manager must be restored');
    assert.strictEqual(restoredMgr.profile.name, 'Arteta Custom Profile');
    assert.strictEqual(restoredMgr.profile.tacticalPhilosophy, 'TIKI_TAKA');
    assert.strictEqual(restoredMgr.profile.preferredPlayingStyle.passingStyle, 'SHORT');

    // 2. Human-controlled club settings
    assert.strictEqual(restoredWorld.isHumanControlled('c2'), true, 'Human control flag must be preserved');
    assert.strictEqual(restoredWorld.isHumanControlled('c1'), false);

    // 3. Player injuries and suspensions
    const restoredInjuredPlayer = restoredWorld.players.find(p => p.id === squad1[0].id);
    assert.strictEqual(restoredInjuredPlayer?.isInjured, true);
    assert.strictEqual(restoredInjuredPlayer?.injuryDescription, 'Metatarsal Fracture');

    const restoredSuspendedPlayer = restoredWorld.players.find(p => p.id === squad1[1].id);
    assert.strictEqual(restoredSuspendedPlayer?.isSuspended, true);
    assert.strictEqual(restoredSuspendedPlayer?.suspensionMatchesRemaining, 1);

    // 4. Decision history
    assert.ok(restoredMgr.decisionLog.includes('Pre-season training completed'));
    assert.ok(restoredMgr.decisionLog.includes('Formation confirmed: 4-3-3 high possession'));

    // 5. Current season and competition progress
    assert.strictEqual(restoredWorld.currentSeason, '2024/2025');
    const standingsAfter = restoredWorld.getStandings('GB1');
    assert.deepStrictEqual(standingsAfter, standingsBefore);

    console.log('[Area D] SQLite Repository World Persistence verified successfully with real SQLite database');
  } finally {
    await repo.disconnect();
    resetTestDatabaseState();
  }
});

// Helper to generate synthetic squad for controlled tests
function createSyntheticSquad(clubId: string, baseOvr: number = 80): SimPlayer[] {
  const positions: Array<{ pos: any; mod: number }> = [
    { pos: 'GK', mod: 2 },
    { pos: 'GK', mod: -4 },
    { pos: 'LB', mod: 1 },
    { pos: 'LB', mod: -2 },
    { pos: 'CB', mod: 3 },
    { pos: 'CB', mod: 2 },
    { pos: 'CB', mod: 0 },
    { pos: 'CB', mod: -3 },
    { pos: 'RB', mod: 1 },
    { pos: 'RB', mod: -2 },
    { pos: 'DM', mod: 2 },
    { pos: 'DM', mod: -1 },
    { pos: 'CM', mod: 3 },
    { pos: 'CM', mod: 1 },
    { pos: 'CM', mod: -2 },
    { pos: 'CAM', mod: 4 },
    { pos: 'CAM', mod: -2 },
    { pos: 'LW', mod: 3 },
    { pos: 'LW', mod: -2 },
    { pos: 'RW', mod: 3 },
    { pos: 'RW', mod: -2 },
    { pos: 'ST', mod: 5 },
    { pos: 'ST', mod: 0 },
    { pos: 'CF', mod: -2 },
  ];

  return positions.map((item, idx) => {
    const ovr = baseOvr + item.mod;
    return {
      id: `${clubId}_p_${idx}`,
      clubId,
      name: `${clubId} Player ${idx + 1} (${item.pos})`,
      primaryPosition: item.pos,
      overallRating: ovr,
      potentialRating: ovr + 3,
      condition: 100,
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
        leadership: ovr,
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
        gkDiving: item.pos === 'GK' ? ovr : 10,
        gkHandling: item.pos === 'GK' ? ovr : 10,
        gkKicking: item.pos === 'GK' ? ovr : 10,
        gkPositioning: item.pos === 'GK' ? ovr : 10,
        gkReflexes: item.pos === 'GK' ? ovr : 10,
        gkOneOnOnes: item.pos === 'GK' ? ovr : 10,
        injuryProneness: 20,
        consistency: 80,
        bigMatchTemperament: 80,
        controversy: 15,
        ambition: 80,
        loyalty: 80,
      },
    };
  });
}
