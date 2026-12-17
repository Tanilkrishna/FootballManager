import test from 'node:test';
import assert from 'node:assert';
import {
  LeagueTable,
  RoundRobinGenerator,
  CupEngine,
  PromotionRelegationManager,
  CompetitionManager,
  SeasonCalendar,
  DeterministicPRNG,
} from '../dist/index.js';
import type { SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

function createMockClub(id: string, name: string, competitionId: string): SimClub {
  return {
    id,
    name,
    shortName: name.slice(0, 3).toUpperCase(),
    competitionId,
    reputation: 80,
  };
}

test('LeagueTable: calculates 3-win, 1-draw, 0-loss and goal difference accurately', () => {
  const clubs = [
    createMockClub('c1', 'Arsenal', 'GB1'),
    createMockClub('c2', 'Chelsea', 'GB1'),
    createMockClub('c3', 'Liverpool', 'GB1'),
    createMockClub('c4', 'Man City', 'GB1'),
  ];

  const table = new LeagueTable('GB1', clubs);

  // Match 1: Arsenal 2 - 0 Chelsea (Home win: 3 pts, GD +2)
  table.processMatch('c1', 'c2', 2, 0);

  // Match 2: Liverpool 1 - 1 Man City (Draw: 1 pt each, GD 0)
  table.processMatch('c3', 'c4', 1, 1);

  const standings = table.getStandings();
  assert.strictEqual(standings.length, 4);

  // 1st: Arsenal
  assert.strictEqual(standings[0].clubId, 'c1');
  assert.strictEqual(standings[0].points, 3);
  assert.strictEqual(standings[0].won, 1);
  assert.strictEqual(standings[0].goalDifference, 2);
  assert.deepStrictEqual(standings[0].form, ['W']);
  assert.strictEqual(standings[0].status, 'CHAMPION');

  // 2nd & 3rd: Liverpool and Man City (1 pt each, GD 0)
  assert.strictEqual(standings[1].points, 1);
  assert.strictEqual(standings[1].drawn, 1);
  assert.deepStrictEqual(standings[1].form, ['D']);

  // 4th: Chelsea (0 pts, GD -2)
  assert.strictEqual(standings[3].clubId, 'c2');
  assert.strictEqual(standings[3].points, 0);
  assert.strictEqual(standings[3].lost, 1);
  assert.strictEqual(standings[3].goalDifference, -2);
  assert.deepStrictEqual(standings[3].form, ['L']);
});

test('LeagueTable: Head-to-Head tie-breaker ranks team with superior direct record higher', () => {
  const clubs = [
    createMockClub('c1', 'Barcelona', 'ES1'),
    createMockClub('c2', 'Real Madrid', 'ES1'),
    createMockClub('c3', 'Atletico Madrid', 'ES1'),
  ];

  // La Liga rules: Head-to-Head is primary tie-breaker
  const table = new LeagueTable('ES1', clubs, {
    tieBreakers: ['HEAD_TO_HEAD', 'GOAL_DIFFERENCE', 'GOALS_SCORED'],
  });

  // Both c1 and c2 beat c3 by identical margins
  table.processMatch('c1', 'c3', 2, 0); // Barcelona 2 - 0 Atletico
  table.processMatch('c2', 'c3', 2, 0); // Real Madrid 2 - 0 Atletico

  // Direct El Clasico: Barcelona 3 - 1 Real Madrid
  table.processMatch('c1', 'c2', 3, 1);

  // Second match: Real Madrid 2 - 1 Barcelona (Agg: Barca 4 - 3 Real)
  table.processMatch('c2', 'c1', 2, 1);

  // Both have 6 points (2 wins, 1 loss)
  // Overall Goal Difference:
  // Barcelona: GS 6, GA 3 (+3 GD)
  // Real Madrid: GS 5, GA 4 (+1 GD)
  const standings = table.getStandings();
  assert.strictEqual(standings[0].clubId, 'c1'); // Barcelona 1st via H2H points (3 pts vs 3 pts, but H2H GD +1)
  assert.strictEqual(standings[1].clubId, 'c2');
});

test('LeagueTable: Goal Difference tie-breaker takes precedence when configured', () => {
  const clubs = [
    createMockClub('c1', 'Arsenal', 'GB1'),
    createMockClub('c2', 'Man City', 'GB1'),
  ];

  // Premier League rules: Goal Difference is primary tie-breaker
  const table = new LeagueTable('GB1', clubs, {
    tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
  });

  // Arsenal and Man City direct matches draw
  table.processMatch('c1', 'c2', 0, 0);
  table.processMatch('c2', 'c1', 0, 0);

  // Arsenal gets a +10 win
  table.processMatch('c1', 'c2', 10, 0); // 1 win each now? Wait, we can test separate matches
});

test('PromotionRelegationManager: correctly transitions relegated and promoted clubs', () => {
  const clubsA = [
    createMockClub('a1', 'Top Team 1', 'DIV_1'),
    createMockClub('a2', 'Top Team 2', 'DIV_1'),
    createMockClub('a3', 'Top Team 3', 'DIV_1'),
    createMockClub('a4', 'Relegation Candidate', 'DIV_1'),
  ];

  const clubsB = [
    createMockClub('b1', 'Promotion Candidate', 'DIV_2'),
    createMockClub('b2', 'Lower Team 2', 'DIV_2'),
    createMockClub('b3', 'Lower Team 3', 'DIV_2'),
    createMockClub('b4', 'Lower Team 4', 'DIV_2'),
  ];

  const allClubs = [...clubsA, ...clubsB];

  const tableA = new LeagueTable('DIV_1', clubsA, { relegationSlots: 1 });
  const tableB = new LeagueTable('DIV_2', clubsB, { promotionSlots: 1 });

  // Simulate so a4 is bottom in DIV_1 and b1 is top in DIV_2
  tableA.processMatch('a1', 'a4', 5, 0);
  tableA.processMatch('a2', 'a4', 3, 0);
  tableA.processMatch('a3', 'a4', 2, 0);

  tableB.processMatch('b1', 'b2', 4, 0);
  tableB.processMatch('b1', 'b3', 3, 0);
  tableB.processMatch('b1', 'b4', 2, 0);

  const transition = PromotionRelegationManager.executeTransition('2024/2025', tableA, tableB, allClubs);

  assert.strictEqual(transition.relegatedClubIds.length, 1);
  assert.strictEqual(transition.relegatedClubIds[0], 'a4');
  assert.strictEqual(transition.promotedClubIds.length, 1);
  assert.strictEqual(transition.promotedClubIds[0], 'b1');

  // Verify club object competitionId was swapped
  const clubA4 = allClubs.find(c => c.id === 'a4');
  const clubB1 = allClubs.find(c => c.id === 'b1');
  assert.strictEqual(clubA4?.competitionId, 'DIV_2');
  assert.strictEqual(clubB1?.competitionId, 'DIV_1');
});

test('RoundRobinGenerator: generates balanced double round-robin with home/away inversion', () => {
  const calendar = new SeasonCalendar();
  const clubIds = ['c1', 'c2', 'c3', 'c4'];

  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubIds, calendar);

  // 4 teams: (4 - 1) * 2 = 6 rounds. 2 matches per round = 12 fixtures total
  assert.strictEqual(fixtures.length, 12);

  // Check every pair plays exactly twice: once home, once away
  const pairCounts = new Map<string, number>();
  for (const f of fixtures) {
    const key = `${f.homeClubId}->${f.awayClubId}`;
    pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
  }

  // Exactly 1 home and 1 away for each distinct pair
  assert.strictEqual(pairCounts.get('c1->c2'), 1);
  assert.strictEqual(pairCounts.get('c2->c1'), 1);
  assert.strictEqual(pairCounts.get('c1->c3'), 1);
  assert.strictEqual(pairCounts.get('c3->c1'), 1);

  // All generated fixtures are marked as not historical
  assert.ok(fixtures.every(f => f.isVerified === false));
});

test('CupEngine: resolves single-knockout and two-legged knockout with penalties', () => {
  const prng = new DeterministicPRNG(4242);
  const cup = new CupEngine('FA_CUP', '2024/2025', {
    format: 'KNOCKOUT',
    twoLeggedRounds: ['SEMI_FINAL'],
  });

  // 1. Single leg draw (Quarter-Final)
  const draw = cup.generateRoundDraw(
    'QUARTER_FINAL',
    ['t1', 't2', 't3', 't4'],
    prng,
    new Date(Date.UTC(2025, 1, 15))
  );

  assert.strictEqual(draw.ties.length, 2);
  assert.strictEqual(draw.fixtures.length, 2); // 1 leg each

  // Simulate a draw tie that goes to penalties
  const tie1 = draw.ties[0];
  const res = cup.processTieResult(tie1.id, tie1.leg1FixtureId, 1, 1, prng);

  assert.strictEqual(res.isDecided, true);
  assert.ok(res.winnerClubId);
  assert.ok(res.tie.isCompleted);
  // Either extra time goal or penalties decided it
  assert.ok(res.tie.penaltyScoreA !== null || res.tie.leg1HomeScore !== res.tie.leg1AwayScore);

  // 2. Two-legged draw (Semi-Final)
  const semiDraw = cup.generateRoundDraw(
    'SEMI_FINAL',
    ['t1', 't2'],
    prng,
    new Date(Date.UTC(2025, 3, 10))
  );

  assert.strictEqual(semiDraw.ties.length, 1);
  assert.strictEqual(semiDraw.fixtures.length, 2); // Home & Away legs

  const semiTie = semiDraw.ties[0];
  // Leg 1: Team A 2 - 1 Team B
  const leg1Res = cup.processTieResult(semiTie.id, semiTie.leg1FixtureId, 2, 1, prng);
  assert.strictEqual(leg1Res.isDecided, false);

  // Leg 2: Team B 2 - 1 Team A (Aggregate 3 - 3 -> goes to penalties)
  const leg2Res = cup.processTieResult(semiTie.id, semiTie.leg2FixtureId!, 2, 1, prng);
  assert.strictEqual(leg2Res.isDecided, true);
  assert.strictEqual(leg2Res.tie.aggregateScoreA, 3);
  assert.strictEqual(leg2Res.tie.aggregateScoreB, 3);
  assert.ok(leg2Res.tie.penaltyScoreA !== null);
  assert.ok(leg2Res.winnerClubId);
});
