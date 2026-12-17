import test from 'node:test';
import assert from 'node:assert';
import {
  FootballWorld,
  InMemoryStorageAdapter,
  RoundRobinGenerator,
  CupEngine,
  SeasonCalendar,
  DeterministicPRNG,
} from '../dist/index.js';
import type {
  Fixture,
  SimClub,
  SimCompetition,
  SimPlayer,
} from '../dist/index.js';

function createMockClub(id: string, name: string, competitionId: string, rep: number = 80): SimClub {
  return {
    id,
    name,
    shortName: name.slice(0, 3).toUpperCase(),
    competitionId,
    reputation: rep,
    primaryColor: '#FFFFFF',
    secondaryColor: '#000000',
  };
}

function createMockCompetitions(): { premierLeague: SimCompetition; championship: SimCompetition } {
  const premierLeague: SimCompetition = {
    id: 'GB1',
    name: 'Premier League',
    code: 'PL',
    country: 'England',
    tier: 1,
    reputation: 95,
    format: 'LEAGUE',
    teamsCount: 4,
    relegationSlots: 1,
    promotionSlots: 0,
    continentalSlots: 2,
    active: true,
    rules: {
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
      relegationSlots: 1,
      promotionSlots: 0,
      continentalSlots: {
        championsLeague: [1, 2],
        europaLeague: [3],
        conferenceLeague: [],
      },
    },
  };

  const championship: SimCompetition = {
    id: 'GB2',
    name: 'Championship',
    code: 'CH',
    country: 'England',
    tier: 2,
    reputation: 75,
    format: 'LEAGUE',
    teamsCount: 4,
    relegationSlots: 0,
    promotionSlots: 1,
    continentalSlots: 0,
    active: true,
    rules: {
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
      relegationSlots: 0,
      promotionSlots: 1,
      continentalSlots: {
        championsLeague: [],
        europaLeague: [],
        conferenceLeague: [],
      },
    },
  };

  return { premierLeague, championship };
}

test('Benchmark 1: Advance one complete football season and verify champion', async () => {
  const { premierLeague } = createMockCompetitions();
  const clubs = [
    createMockClub('c1', 'Arsenal', 'GB1', 88),
    createMockClub('c2', 'Chelsea', 'GB1', 82),
    createMockClub('c3', 'Liverpool', 'GB1', 86),
    createMockClub('c4', 'Man City', 'GB1', 90),
  ];

  const calendar = new SeasonCalendar();
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin(
    'GB1',
    '2024/2025',
    clubs.map(c => c.id),
    calendar
  );

  const world = new FootballWorld([premierLeague], clubs, [], fixtures, { seed: 42 });

  // Advance full season
  const res = await world.advanceSeason();

  assert.strictEqual(res.season, '2024/2025');
  assert.ok(res.championClubId);

  // Verify all 2024/2025 fixtures completed
  const seasonFixtures = world.fixtures.filter(f => f.season === '2024/2025');
  assert.strictEqual(seasonFixtures.filter(f => f.status === 'COMPLETED').length, seasonFixtures.length);

  // Verify next season 2025/2026 fixtures were generated
  const nextSeasonFixtures = world.fixtures.filter(f => f.season === '2025/2026');
  assert.strictEqual(nextSeasonFixtures.length, seasonFixtures.length);
  assert.ok(nextSeasonFixtures.every(f => f.status === 'SCHEDULED'));

  // Standings check
  const standings = world.getStandings('GB1');
  assert.strictEqual(standings.length, 4);
  assert.strictEqual(standings[0].clubId, res.championClubId);
  assert.strictEqual(standings[0].status, 'CHAMPION');
  // Every team must have played (4 - 1) * 2 = 6 games
  assert.ok(standings.every(s => s.played === 6));
});

test('Benchmark 2: Simulate simultaneous domestic and European competitions', async () => {
  const { premierLeague } = createMockCompetitions();
  const clubs = [
    createMockClub('c1', 'Arsenal', 'GB1', 88),
    createMockClub('c2', 'Chelsea', 'GB1', 82),
    createMockClub('c3', 'Liverpool', 'GB1', 86),
    createMockClub('c4', 'Man City', 'GB1', 90),
  ];

  const calendar = new SeasonCalendar();
  const domesticFixtures = RoundRobinGenerator.generateDoubleRoundRobin(
    'GB1',
    '2024/2025',
    clubs.map(c => c.id),
    calendar
  );

  // Add European midweek fixtures for c1 and c4
  const euroFixtures: Fixture[] = [
    {
      id: 'fix_ucl_1',
      competitionId: 'CL',
      season: '2024/2025',
      round: 1,
      homeClubId: 'c1',
      awayClubId: 'c4',
      scheduledDate: new Date(Date.UTC(2024, 8, 17, 19, 45, 0)), // Midweek Sept 17
      status: 'SCHEDULED',
      isVerified: false,
    },
    {
      id: 'fix_ucl_2',
      competitionId: 'CL',
      season: '2024/2025',
      round: 2,
      homeClubId: 'c4',
      awayClubId: 'c1',
      scheduledDate: new Date(Date.UTC(2024, 9, 1, 19, 45, 0)), // Midweek Oct 1
      status: 'SCHEDULED',
      isVerified: false,
    },
  ];

  const allFixtures = [...domesticFixtures, ...euroFixtures];
  const world = new FootballWorld([premierLeague], clubs, [], allFixtures, { seed: 100 });

  // Advance 60 days
  for (let day = 0; day < 60; day++) {
    await world.advanceDay();
  }

  // Verify that both domestic and European fixtures were simulated on their respective matchdays
  const euro1 = allFixtures.find(f => f.id === 'fix_ucl_1');
  assert.strictEqual(euro1?.status, 'COMPLETED');
  assert.ok(euro1?.homeScore !== null);
  assert.ok(euro1?.awayScore !== null);

  const standings = world.getStandings('GB1');
  assert.ok(standings.some(s => s.played > 0));
});

test('Benchmark 3: Mathematical integrity of standings after every matchday', async () => {
  const { premierLeague } = createMockCompetitions();
  const clubs = [
    createMockClub('c1', 'Arsenal', 'GB1', 85),
    createMockClub('c2', 'Chelsea', 'GB1', 82),
    createMockClub('c3', 'Liverpool', 'GB1', 86),
    createMockClub('c4', 'Man City', 'GB1', 89),
  ];

  const calendar = new SeasonCalendar();
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubs.map(c => c.id), calendar);
  const world = new FootballWorld([premierLeague], clubs, [], fixtures, { seed: 999 });

  // Advance matchday by matchday and check mathematical laws every time
  for (let m = 0; m < 6; m++) {
    await world.advanceToNextMatchday();
    const standings = world.getStandings('GB1');

    let totalGoalsFor = 0;
    let totalGoalsAgainst = 0;

    for (const entry of standings) {
      assert.strictEqual(entry.played, entry.won + entry.drawn + entry.lost);
      assert.strictEqual(entry.goalDifference, entry.goalsFor - entry.goalsAgainst);
      assert.strictEqual(entry.points, entry.won * 3 + entry.drawn * 1);
      totalGoalsFor += entry.goalsFor;
      totalGoalsAgainst += entry.goalsAgainst;
    }

    // Zero-sum invariant: total goals scored across league MUST equal total goals conceded
    assert.strictEqual(totalGoalsFor, totalGoalsAgainst);
  }
});

test('Benchmark 4: Verify Promotion and Relegation transitions', async () => {
  const { premierLeague, championship } = createMockCompetitions();

  const clubs = [
    createMockClub('c1', 'Arsenal', 'GB1', 90),
    createMockClub('c2', 'Chelsea', 'GB1', 80),
    createMockClub('c3', 'Liverpool', 'GB1', 85),
    createMockClub('c4', 'Relegation Candidate', 'GB1', 40), // Low rep -> relegated
    createMockClub('ch1', 'Promotion Candidate', 'GB2', 88), // High rep -> promoted
    createMockClub('ch2', 'Championship 2', 'GB2', 65),
    createMockClub('ch3', 'Championship 3', 'GB2', 60),
    createMockClub('ch4', 'Championship 4', 'GB2', 55),
  ];

  const calendar = new SeasonCalendar();
  const fixturesPL = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', ['c1', 'c2', 'c3', 'c4'], calendar);
  const fixturesCH = RoundRobinGenerator.generateDoubleRoundRobin('GB2', '2024/2025', ['ch1', 'ch2', 'ch3', 'ch4'], calendar);

  const world = new FootballWorld(
    [premierLeague, championship],
    clubs,
    [],
    [...fixturesPL, ...fixturesCH],
    { seed: 777 }
  );

  const seasonResult = await world.advanceSeason();

  assert.ok(seasonResult.transitions.length > 0);
  const trans = seasonResult.transitions[0];
  assert.strictEqual(trans.relegatedClubIds.length, 1);
  assert.strictEqual(trans.promotedClubIds.length, 1);

  // Check swapped competitions
  const relegatedClub = clubs.find(c => c.id === trans.relegatedClubIds[0]);
  const promotedClub = clubs.find(c => c.id === trans.promotedClubIds[0]);
  assert.strictEqual(relegatedClub?.competitionId, 'GB2');
  assert.strictEqual(promotedClub?.competitionId, 'GB1');
});

test('Benchmark 5: Verify Cup progression from Quarter-Final to Final', () => {
  const prng = new DeterministicPRNG(12345);
  const cup = new CupEngine('CUP_1', '2024/2025');

  // Quarter-Finals with 8 clubs
  const qfClubs = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'];
  const qf = cup.generateRoundDraw('QUARTER_FINAL', qfClubs, prng, new Date(Date.UTC(2025, 1, 10)));
  assert.strictEqual(qf.ties.length, 4);

  // Simulate QF ties
  const sfClubs: string[] = [];
  for (const tie of qf.ties) {
    const res = cup.processTieResult(tie.id, tie.leg1FixtureId, prng.nextInt(0, 3), prng.nextInt(0, 3), prng);
    assert.strictEqual(res.isDecided, true);
    sfClubs.push(res.winnerClubId!);
  }
  assert.strictEqual(sfClubs.length, 4);

  // Semi-Finals with 4 clubs
  const sf = cup.generateRoundDraw('SEMI_FINAL', sfClubs, prng, new Date(Date.UTC(2025, 2, 15)));
  assert.strictEqual(sf.ties.length, 2);

  const finalClubs: string[] = [];
  for (const tie of sf.ties) {
    // If two-legged, simulate both legs
    if (tie.isTwoLegged) {
      cup.processTieResult(tie.id, tie.leg1FixtureId, 1, 0, prng);
      const res2 = cup.processTieResult(tie.id, tie.leg2FixtureId!, 2, 0, prng);
      assert.strictEqual(res2.isDecided, true);
      finalClubs.push(res2.winnerClubId!);
    } else {
      const res = cup.processTieResult(tie.id, tie.leg1FixtureId, 2, 1, prng);
      finalClubs.push(res.winnerClubId!);
    }
  }
  assert.strictEqual(finalClubs.length, 2);

  // Final with 2 clubs
  const finalDraw = cup.generateRoundDraw('FINAL', finalClubs, prng, new Date(Date.UTC(2025, 4, 17)));
  assert.strictEqual(finalDraw.ties.length, 1);
  const finalTie = finalDraw.ties[0];
  const finalRes = cup.processTieResult(finalTie.id, finalTie.leg1FixtureId, 1, 0, prng);
  assert.strictEqual(finalRes.isDecided, true);
  assert.ok(finalRes.winnerClubId);
});

test('Benchmark 6: Verify postponed fixtures and intelligent rescheduling', async () => {
  const { premierLeague } = createMockCompetitions();
  const clubs = [
    createMockClub('c1', 'Arsenal', 'GB1'),
    createMockClub('c2', 'Chelsea', 'GB1'),
    createMockClub('c3', 'Liverpool', 'GB1'),
    createMockClub('c4', 'Man City', 'GB1'),
  ];

  const calendar = new SeasonCalendar();
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubs.map(c => c.id), calendar);

  // Postpone round 1 match between c1 and c2
  const targetFixture = fixtures[0];
  targetFixture.status = 'POSTPONED';
  targetFixture.postponedReason = 'Clash with Cup Replay';

  const world = new FootballWorld([premierLeague], clubs, [], fixtures, { seed: 555 });

  // Reschedule fixture to next free slot
  const res = calendar.findNextAvailableSlot('c1', 'c2', new Date(Date.UTC(2024, 7, 20)), fixtures, 'MIDWEEK');
  assert.ok(res);
  targetFixture.scheduledDate = res;
  targetFixture.status = 'SCHEDULED';

  // Advance simulation through the rescheduled date
  while (world.currentDate.getTime() <= res.getTime()) {
    await world.advanceDay();
  }

  // The postponed fixture must have successfully simulated!
  assert.strictEqual(targetFixture.status, 'COMPLETED');
  assert.ok(targetFixture.homeScore !== null);
  assert.ok(targetFixture.awayScore !== null);
});

test('Benchmark 7: Verify transfer windows open, deadline day, and close', async () => {
  const { premierLeague } = createMockCompetitions();
  const clubs = [createMockClub('c1', 'Club A', 'GB1'), createMockClub('c2', 'Club B', 'GB1')];

  // Start world at August 30, 2024 (Summer window open)
  const world = new FootballWorld([premierLeague], clubs, [], [], {
    seed: 123,
    initialDate: new Date(Date.UTC(2024, 7, 30, 0, 0, 0)),
  });

  // Aug 31: Open
  const aug31 = await world.advanceDay();
  assert.strictEqual(aug31.currentDate.getUTCDate(), 31);
  assert.strictEqual(aug31.isTransferWindowOpen, true);
  assert.strictEqual(aug31.isDeadlineDay, false);

  // Sept 1: Deadline Day (open & deadline)
  const sept1 = await world.advanceDay();
  assert.strictEqual(sept1.currentDate.getUTCDate(), 1);
  assert.strictEqual(sept1.isTransferWindowOpen, true);
  assert.strictEqual(sept1.isDeadlineDay, true);

  // Sept 2: Closed
  const sept2 = await world.advanceDay();
  assert.strictEqual(sept2.currentDate.getUTCDate(), 2);
  assert.strictEqual(sept2.isTransferWindowOpen, false);
  assert.strictEqual(sept2.isDeadlineDay, false);
});

test('Benchmark 8: Save and reload world without losing state', async () => {
  const { premierLeague } = createMockCompetitions();
  const clubs = [
    createMockClub('c1', 'Arsenal', 'GB1', 88),
    createMockClub('c2', 'Chelsea', 'GB1', 82),
  ];

  const calendar = new SeasonCalendar();
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', ['c1', 'c2'], calendar);

  const storage = new InMemoryStorageAdapter();
  const world = new FootballWorld([premierLeague], clubs, [], fixtures, {
    seed: 8888,
    storageAdapter: storage,
  });

  // Advance 3 matchdays
  await world.advanceToNextMatchday();
  const standingsBefore = world.getStandings('GB1');
  const dateBefore = world.currentDate.toISOString();

  // Save state
  await world.saveWorld();

  // Create brand new blank world and load
  const restoredWorld = new FootballWorld([], [], [], [], { storageAdapter: storage });
  await restoredWorld.loadWorld();

  assert.strictEqual(restoredWorld.currentDate.toISOString(), dateBefore);
  assert.strictEqual(restoredWorld.seed, 8888);
  assert.strictEqual(restoredWorld.clubs.length, 2);

  const standingsAfter = restoredWorld.getStandings('GB1');
  assert.deepStrictEqual(standingsAfter, standingsBefore);
});

test('Benchmark 9: Replay with same seed confirms 100% deterministic results', async () => {
  const { premierLeague } = createMockCompetitions();
  const getClubs = () => [
    createMockClub('c1', 'Arsenal', 'GB1', 85),
    createMockClub('c2', 'Chelsea', 'GB1', 80),
    createMockClub('c3', 'Liverpool', 'GB1', 86),
    createMockClub('c4', 'Man City', 'GB1', 90),
  ];

  const calendar = new SeasonCalendar();

  // Run 1
  const fixtures1 = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', ['c1', 'c2', 'c3', 'c4'], calendar);
  const world1 = new FootballWorld([premierLeague], getClubs(), [], fixtures1, { seed: 424242 });
  await world1.advanceSeason();
  const standings1 = world1.getStandings('GB1');

  // Run 2 (identical seed)
  const fixtures2 = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', ['c1', 'c2', 'c3', 'c4'], calendar);
  const world2 = new FootballWorld([premierLeague], getClubs(), [], fixtures2, { seed: 424242 });
  await world2.advanceSeason();
  const standings2 = world2.getStandings('GB1');

  // Exact 100% deterministic match
  assert.strictEqual(standings1.length, standings2.length);
  for (let i = 0; i < standings1.length; i++) {
    assert.strictEqual(standings1[i].clubId, standings2[i].clubId);
    assert.strictEqual(standings1[i].points, standings2[i].points);
    assert.strictEqual(standings1[i].won, standings2[i].won);
    assert.strictEqual(standings1[i].drawn, standings2[i].drawn);
    assert.strictEqual(standings1[i].lost, standings2[i].lost);
    assert.strictEqual(standings1[i].goalsFor, standings2[i].goalsFor);
    assert.strictEqual(standings1[i].goalsAgainst, standings2[i].goalsAgainst);
    assert.strictEqual(standings1[i].goalDifference, standings2[i].goalDifference);
  }
});
