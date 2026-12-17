import test from 'node:test';
import assert from 'node:assert';
import {
  RoundRobinGenerator,
  FixtureValidator,
  CompetitionConfigRegistry,
  FixtureScheduler,
  SeasonCalendar,
} from '../dist/index.js';
import type { Fixture, SimClub, CompetitionSeasonConfig } from '../dist/index.js';

function createDummyClubIds(count: number, prefix: string = 'club'): string[] {
  const clubs: string[] = [];
  for (let i = 1; i <= count; i++) {
    clubs.push(`${prefix}_${i}`);
  }
  return clubs;
}

test('Phase 5.5.1 Suite 1: Mathematical Totals and Double Round-Robin Symmetries', () => {
  const calendar = new SeasonCalendar();

  // Test 20-team league (Premier League / La Liga / Serie A)
  const clubIds20 = createDummyClubIds(20, 'pl');
  const schedule20 = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubIds20, calendar);

  assert.strictEqual(schedule20.length, 380, '20-team league must generate exactly 380 fixtures (20 * 19)');
  
  // Test 18-team league (Bundesliga / Ligue 1)
  const clubIds18 = createDummyClubIds(18, 'bl');
  const schedule18 = RoundRobinGenerator.generateDoubleRoundRobin('L1', '2024/2025', clubIds18, calendar);

  assert.strictEqual(schedule18.length, 306, '18-team league must generate exactly 306 fixtures (18 * 17)');

  // Test 16-team league
  const clubIds16 = createDummyClubIds(16, 'l16');
  const schedule16 = RoundRobinGenerator.generateDoubleRoundRobin('TEST16', '2024/2025', clubIds16, calendar);

  assert.strictEqual(schedule16.length, 240, '16-team league must generate exactly 240 fixtures (16 * 15)');

  // Verify pairing symmetry and balance on 20-team schedule
  const clubHomeCounts = new Map<string, number>();
  const clubAwayCounts = new Map<string, number>();
  const directedPairings = new Set<string>();

  for (const f of schedule20) {
    // Zero self fixtures
    assert.notStrictEqual(f.homeClubId, f.awayClubId, `Club cannot play against itself: ${f.homeClubId}`);

    // Track pairings
    const pairKey = `${f.homeClubId}->${f.awayClubId}`;
    assert.strictEqual(directedPairings.has(pairKey), false, `Duplicate pairing found: ${pairKey}`);
    directedPairings.add(pairKey);

    clubHomeCounts.set(f.homeClubId, (clubHomeCounts.get(f.homeClubId) || 0) + 1);
    clubAwayCounts.set(f.awayClubId, (clubAwayCounts.get(f.awayClubId) || 0) + 1);

    // Provenance verification
    assert.strictEqual(f.scheduleProvenance, 'PROCEDURALLY_GENERATED_SCHEDULE');
    assert.strictEqual(f.isHistorical, false);
    assert.strictEqual(f.isVerified, false);
  }

  // Each team must play 19 home and 19 away games
  for (const cid of clubIds20) {
    assert.strictEqual(clubHomeCounts.get(cid), 19, `${cid} must play exactly 19 home matches`);
    assert.strictEqual(clubAwayCounts.get(cid), 19, `${cid} must play exactly 19 away matches`);
  }

  // For every A->B, there must be a B->A
  for (const c1 of clubIds20) {
    for (const c2 of clubIds20) {
      if (c1 !== c2) {
        assert.ok(directedPairings.has(`${c1}->${c2}`), `Missing fixture: ${c1} home against ${c2}`);
      }
    }
  }

  // Exactly 38 rounds with 10 matches per round
  const roundCounts = new Map<number, number>();
  for (const f of schedule20) {
    roundCounts.set(f.round, (roundCounts.get(f.round) || 0) + 1);
  }
  assert.strictEqual(roundCounts.size, 38, 'Must have 38 distinct rounds');
  for (const [round, count] of roundCounts.entries()) {
    assert.strictEqual(count, 10, `Round ${round} must have exactly 10 matches`);
  }
});

test('Phase 5.5.1 Suite 2: Deterministic PRNG Seeding for Fixture Generation', () => {
  const calendar = new SeasonCalendar();
  const clubIds = createDummyClubIds(20, 'club');

  // Same seed produces identical schedule
  const scheduleSeed1A = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubIds, calendar, { seed: 12345 });
  const scheduleSeed1B = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubIds, calendar, { seed: 12345 });

  assert.strictEqual(scheduleSeed1A.length, scheduleSeed1B.length);
  for (let i = 0; i < scheduleSeed1A.length; i++) {
    assert.strictEqual(scheduleSeed1A[i].id, scheduleSeed1B[i].id);
    assert.strictEqual(scheduleSeed1A[i].homeClubId, scheduleSeed1B[i].homeClubId);
    assert.strictEqual(scheduleSeed1A[i].awayClubId, scheduleSeed1B[i].awayClubId);
    assert.strictEqual(scheduleSeed1A[i].round, scheduleSeed1B[i].round);
  }

  // Different seed produces different fixture ordering / pairings per round
  const scheduleSeed2 = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubIds, calendar, { seed: 99999 });
  let hasDifference = false;
  for (let i = 0; i < scheduleSeed1A.length; i++) {
    if (scheduleSeed1A[i].homeClubId !== scheduleSeed2[i].homeClubId ||
        scheduleSeed1A[i].awayClubId !== scheduleSeed2[i].awayClubId) {
      hasDifference = true;
      break;
    }
  }
  assert.ok(hasDifference, 'Different seed must produce different match ordering');
});

test('Phase 5.5.1 Suite 3: FixtureValidator Comprehensive Integrity Verification', () => {
  const calendar = new SeasonCalendar();
  const clubIds = createDummyClubIds(20, 'pl');
  const config = CompetitionConfigRegistry.getConfig('GB1', '2024/2025')!;
  assert.ok(config, 'GB1 2024/2025 configuration must be registered');

  const validSchedule = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubIds, calendar);
  
  // 1. Valid schedule passes with 0 errors
  const validReport = FixtureValidator.validateSchedule(validSchedule, config, clubIds);
  assert.strictEqual(validReport.isValid, true);
  assert.strictEqual(validReport.issues.filter(i => i.severity === 'ERROR').length, 0);
  assert.strictEqual(validReport.provenanceBreakdown.procedurallyGeneratedCount, 380);
  assert.strictEqual(validReport.provenanceBreakdown.officialHistoricalCount, 0);
  assert.strictEqual(validReport.noSelfFixtures, true);
  assert.strictEqual(validReport.noDuplicatePairings, true);
  assert.strictEqual(validReport.homeAwayBalanceValid, true);
  assert.strictEqual(validReport.pairingCompletenessValid, true);

  // 2. Missing fixtures detection
  const shortSchedule = validSchedule.slice(0, 370);
  const shortReport = FixtureValidator.validateSchedule(shortSchedule, config, clubIds);
  assert.strictEqual(shortReport.isValid, false);
  assert.ok(shortReport.issues.some(i => i.code === 'FIXTURE_COUNT_MISMATCH'));

  // 3. Self-fixture detection
  const selfFixtureSchedule = validSchedule.map(f => ({ ...f }));
  selfFixtureSchedule[0] = {
    ...selfFixtureSchedule[0],
    homeClubId: 'pl_1',
    awayClubId: 'pl_1',
  };
  const selfReport = FixtureValidator.validateSchedule(selfFixtureSchedule, config, clubIds);
  assert.strictEqual(selfReport.isValid, false);
  assert.strictEqual(selfReport.noSelfFixtures, false);
  assert.ok(selfReport.issues.some(i => i.code === 'SELF_FIXTURE'));

  // 4. Duplicate pairing detection
  const duplicateSchedule = validSchedule.map(f => ({ ...f }));
  duplicateSchedule[1] = {
    ...duplicateSchedule[1],
    homeClubId: duplicateSchedule[0].homeClubId,
    awayClubId: duplicateSchedule[0].awayClubId,
  };
  const dupReport = FixtureValidator.validateSchedule(duplicateSchedule, config, clubIds);
  assert.strictEqual(dupReport.isValid, false);
  assert.strictEqual(dupReport.noDuplicatePairings, false);
  assert.ok(dupReport.issues.some(i => i.code === 'DUPLICATE_PAIRING'));

  // 5. Unknown club ID detection
  const invalidClubSchedule = validSchedule.map(f => ({ ...f }));
  invalidClubSchedule[0] = {
    ...invalidClubSchedule[0],
    homeClubId: 'unknown_club_xyz',
  };
  const invalidClubReport = FixtureValidator.validateSchedule(invalidClubSchedule, config, clubIds);
  assert.strictEqual(invalidClubReport.isValid, false);
  assert.ok(invalidClubReport.issues.some(i => i.code === 'INVALID_CLUB_REFERENCE'));

  // 6. Date outside season bounds
  const outOfBoundsSchedule = validSchedule.map(f => ({ ...f }));
  outOfBoundsSchedule[0] = {
    ...outOfBoundsSchedule[0],
    scheduledDate: '2023-01-01',
  };
  const dateReport = FixtureValidator.validateSchedule(outOfBoundsSchedule, config, clubIds);
  assert.strictEqual(dateReport.datesWithinSeasonBounds, false);
  assert.ok(dateReport.issues.some(i => i.code === 'DATE_OUT_OF_BOUNDS'));
});

test('Phase 5.5.1 Suite 4: Postponement and Rescheduling Lifecycle', () => {
  const testFixture: Fixture = {
    id: 'fix_lifecycle_1',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 10,
    homeClubId: 'arsenal',
    awayClubId: 'chelsea',
    scheduledDate: '2024-10-26T15:00:00Z',
    status: 'SCHEDULED',
    homeScore: 0,
    awayScore: 0,
    isVerified: false,
    scheduleProvenance: 'PROCEDURALLY_GENERATED_SCHEDULE',
  };

  // 1. Postpone fixture
  const postponed = FixtureScheduler.postponeFixture(testFixture, 'Adverse weather conditions (Storm Dennis)', 'LEAGUE_OFFICIAL');
  assert.strictEqual(postponed.status, 'POSTPONED');
  assert.strictEqual(postponed.postponedReason, 'Adverse weather conditions (Storm Dennis)');
  assert.strictEqual(postponed.originalScheduledDate, '2024-10-26T15:00:00Z');
  assert.strictEqual(postponed.statusHistory?.length, 1);
  assert.strictEqual(postponed.statusHistory[0].previousStatus, 'SCHEDULED');
  assert.strictEqual(postponed.statusHistory[0].newStatus, 'POSTPONED');
  assert.strictEqual(postponed.statusHistory[0].reason, 'Adverse weather conditions (Storm Dennis)');
  assert.strictEqual(postponed.statusHistory[0].authority, 'LEAGUE_OFFICIAL');

  // 2. Reschedule fixture to specific date
  const rescheduled = FixtureScheduler.rescheduleFixtureToDate(postponed, '2024-12-10T19:45:00Z', 'Midweek fixture slot allocated', 'LEAGUE_OFFICIAL');
  assert.strictEqual(rescheduled.status, 'SCHEDULED');
  assert.strictEqual(rescheduled.scheduledDate, '2024-12-10T19:45:00Z');
  assert.strictEqual(rescheduled.originalScheduledDate, '2024-10-26T15:00:00Z');
  assert.strictEqual(rescheduled.rescheduledCount, 1);
  assert.strictEqual(rescheduled.statusHistory?.length, 2);
  assert.strictEqual(rescheduled.statusHistory[1].previousStatus, 'POSTPONED');
  assert.strictEqual(rescheduled.statusHistory[1].newStatus, 'RESCHEDULED');
  assert.strictEqual(rescheduled.statusHistory[1].date, '2024-12-10T19:45:00Z');

  // 3. Prevent rescheduling completed fixtures
  const completedFixture: Fixture = {
    ...rescheduled,
    status: 'COMPLETED',
    homeScore: 2,
    awayScore: 1,
  };

  assert.throws(() => {
    FixtureScheduler.postponeFixture(completedFixture, 'Late attempt to postpone');
  }, /Cannot postpone completed fixture/);

  assert.throws(() => {
    FixtureScheduler.rescheduleFixtureToDate(completedFixture, '2024-12-20T20:00:00Z');
  }, /Cannot reschedule completed fixture/);
});

test('Phase 5.5.1 Suite 5: CompetitionConfigRegistry Format Verification', () => {
  // Premier League (GB1)
  const gb1 = CompetitionConfigRegistry.getConfig('GB1', '2024/2025');
  assert.ok(gb1);
  assert.strictEqual(gb1.format, 'DOUBLE_ROUND_ROBIN');
  assert.strictEqual(gb1.participantsCount, 20);
  assert.strictEqual(gb1.totalMatchdays, 38);
  assert.strictEqual(gb1.relegationSlots, 3);
  assert.strictEqual(gb1.qualificationSlots.length, 4); // CL, EL, ECL, RELEGATION

  // Bundesliga (L1)
  const l1 = CompetitionConfigRegistry.getConfig('L1', '2024/2025');
  assert.ok(l1);
  assert.strictEqual(l1.participantsCount, 18);
  assert.strictEqual(l1.totalMatchdays, 34);
  assert.strictEqual(l1.relegationSlots, 2);
  assert.strictEqual(l1.relegationPlayoffSlots, 1);

  // Ligue 1 (FR1)
  const fr1 = CompetitionConfigRegistry.getConfig('FR1', '2024/2025');
  assert.ok(fr1);
  assert.strictEqual(fr1.participantsCount, 18);
  assert.strictEqual(fr1.totalMatchdays, 34);

  // Champions League (CL)
  const cl = CompetitionConfigRegistry.getConfig('CL', '2024/2025');
  assert.ok(cl);
  assert.strictEqual(cl.format, 'MULTI_STAGE');
  assert.strictEqual(cl.participantsCount, 36);
  assert.strictEqual(cl.totalMatchdays, 17);
  assert.strictEqual(cl.knockoutStages?.length, 5); // Play-offs, R16, QF, SF, Final
});
