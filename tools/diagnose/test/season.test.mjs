import assert from 'node:assert/strict';
import test from 'node:test';
import { checkWorldInvariants, collectPopulationAndFinancialMetrics, InvariantTracker } from '../simulation/invariants.mjs';

function makeMockWorld() {
  return {
    currentSeason: '2024/2025',
    currentDate: new Date('2024-08-15T00:00:00Z'),
    competitions: [{ id: 'GB1', format: 'LEAGUE', active: true, rules: { pointsForWin: 3, pointsForDraw: 1 } }],
    clubs: [
      { id: 'c1', balanceEur: 1_000_000, transferBudgetEur: 500_000, weeklyWageBudgetEur: 50_000 },
      { id: 'c2', balanceEur: 1_000_000, transferBudgetEur: 500_000, weeklyWageBudgetEur: 50_000 },
    ],
    players: [
      ...Array.from({ length: 11 }, (_, i) => ({
        id: `p1_${i}`,
        clubId: 'c1',
        primaryPosition: i === 0 ? 'GK' : 'CM',
        overallRating: 75,
        potentialRating: 80,
        condition: 100,
        marketValueEur: 1_000_000,
        dateOfBirth: '2000-01-01',
      })),
      ...Array.from({ length: 11 }, (_, i) => ({
        id: `p2_${i}`,
        clubId: 'c2',
        primaryPosition: i === 0 ? 'GK' : 'CM',
        overallRating: 74,
        potentialRating: 79,
        condition: 100,
        marketValueEur: 1_000_000,
        dateOfBirth: '2000-01-01',
      })),
    ],
    fixtures: [
      { id: 'f1', competitionId: 'GB1', homeClubId: 'c1', awayClubId: 'c2', status: 'COMPLETED', homeScore: 2, awayScore: 1 },
    ],
    getStandings() {
      return [
        { clubId: 'c1', played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 2, goalsAgainst: 1, goalDifference: 1, points: 3 },
        { clubId: 'c2', played: 1, won: 0, drawn: 0, lost: 1, goalsFor: 1, goalsAgainst: 2, goalDifference: -1, points: 0 },
      ];
    },
  };
}

test('1. checkWorldInvariants passes on valid football world state', () => {
  const world = makeMockWorld();
  const tracker = new InvariantTracker();
  checkWorldInvariants(world, '2024-08-14', tracker);
  assert.equal(tracker.findings.length, 0);
  assert.ok(tracker.checksPassed >= 4);
});

test('2. checkWorldInvariants detects calendar, player, fixture, finance, and standings violations', () => {
  const world = makeMockWorld();
  world.clubs[0].balanceEur = Number.NaN;
  world.players.push({ id: 'p1_0', clubId: 'missing_club', primaryPosition: 'ST', overallRating: 150, potentialRating: 80, condition: -5 });
  world.fixtures.push({ id: 'f1', competitionId: 'GB1', homeClubId: 'c1', awayClubId: 'c1', status: 'COMPLETED', homeScore: -1, awayScore: 0 });
  world.getStandings = () => [
    { clubId: 'c1', played: 2, won: 1, drawn: 0, lost: 0, goalsFor: 2, goalsAgainst: 1, goalDifference: 5, points: 99 },
  ];

  const tracker = new InvariantTracker();
  checkWorldInvariants(world, '2024-08-20', tracker); // triggers backward date too

  const rules = new Set(tracker.findings.map((f) => f.ruleId));
  assert.ok(rules.has('CALENDAR_BACKWARD_DATE'));
  assert.ok(rules.has('FINANCE_NON_FINITE'));
  assert.ok(rules.has('PLAYER_DUPLICATE_ID'));
  assert.ok(rules.has('PLAYER_OVR_OUT_OF_BOUNDS'));
  assert.ok(rules.has('PLAYER_CONDITION_OUT_OF_BOUNDS'));
  assert.ok(rules.has('PLAYER_ORPHAN_CLUB'));
  assert.ok(rules.has('FIXTURE_DUPLICATE_ID'));
  assert.ok(rules.has('FIXTURE_SELF_PLAY'));
  assert.ok(rules.has('FIXTURE_INVALID_SCORE'));
  assert.ok(rules.has('STANDINGS_PLAYED_MISMATCH'));
  assert.ok(rules.has('STANDINGS_POINTS_MISMATCH'));
  assert.ok(rules.has('STANDINGS_GD_MISMATCH'));
  assert.ok(rules.has('STANDINGS_LEAGUE_BALANCE'));
});

test('3. InvariantTracker deduplicates repeated violations for same rule/season/club', () => {
  const tracker = new InvariantTracker();
  const first = tracker.recordViolation({ ruleId: 'TEST_RULE', season: '2024/2025', date: '2024-08-01', clubId: 'c1', expected: 'a', actual: 'b' });
  const second = tracker.recordViolation({ ruleId: 'TEST_RULE', season: '2024/2025', date: '2024-08-02', clubId: 'c1', expected: 'a', actual: 'b' });
  assert.equal(first, true);
  assert.equal(second, false);
  assert.equal(tracker.findings.length, 1);
});

test('4. collectPopulationAndFinancialMetrics computes accurate aggregates', () => {
  const world = makeMockWorld();
  const m = collectPopulationAndFinancialMetrics(world, 'test', 4096);
  assert.equal(m.clubs, 2);
  assert.equal(m.activePlayers, 22);
  assert.equal(m.avgOvr, 74.5);
  assert.equal(m.completedFixtures, 1);
  assert.equal(m.snapshotBytes, 4096);
});

test('5. Season completion requires zero SCHEDULED fixtures remaining', () => {
  const fixtures = [
    { id: 'f1', season: '2024/2025', status: 'COMPLETED' },
    { id: 'f2', season: '2024/2025', status: 'SCHEDULED' },
  ];
  const prevCompleted = fixtures.filter((f) => f.status === 'COMPLETED').length;
  const prevPending = fixtures.filter((f) => f.status === 'SCHEDULED').length;
  const complete = fixtures.length > 0 && prevPending === 0 && prevCompleted > 0;
  assert.equal(complete, false);
});
