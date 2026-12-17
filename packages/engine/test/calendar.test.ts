import test from 'node:test';
import assert from 'node:assert';
import {
  WorldCalendar,
  SeasonCalendar,
  RecoveryEngine,
  FixtureScheduler,
} from '../dist/index.js';
import type { Fixture, SimPlayer } from '../dist/index.js';

test('SeasonCalendar: accurately identifies real-world 2024/2025 calendar dates', () => {
  const calendar = new SeasonCalendar();
  const schedule = calendar.getSeasonSchedule('2024/2025');

  assert.strictEqual(schedule.season, '2024/2025');
  assert.strictEqual(schedule.seasonStartDate.getUTCFullYear(), 2024);
  assert.strictEqual(schedule.seasonStartDate.getUTCMonth(), 6); // July
  assert.strictEqual(schedule.seasonEndDate.getUTCFullYear(), 2025);
  assert.strictEqual(schedule.seasonEndDate.getUTCMonth(), 5); // June

  // Kickoff in August
  assert.strictEqual(schedule.leagueKickoffDate.getUTCMonth(), 7); // August
  assert.strictEqual(schedule.leagueKickoffDate.getUTCDate(), 16);
});

test('SeasonCalendar: transfer windows open, remain open, trigger deadline day and close', () => {
  const calendar = new SeasonCalendar();

  // Summer window: July 1 to Sept 1, 2024
  const juneDate = new Date(Date.UTC(2024, 5, 20)); // June 20, 2024
  const julyDate = new Date(Date.UTC(2024, 6, 15)); // July 15, 2024
  const augDeadline = new Date(Date.UTC(2024, 8, 1, 12, 0, 0)); // Sept 1, 2024 (deadline day)
  const septLate = new Date(Date.UTC(2024, 8, 10)); // Sept 10, 2024 (closed)

  assert.strictEqual(calendar.isTransferWindowOpen(juneDate), false);
  assert.strictEqual(calendar.isTransferWindowOpen(julyDate), true);
  assert.strictEqual(calendar.getActiveTransferWindow(julyDate)?.type, 'SUMMER');
  assert.strictEqual(calendar.isTransferWindowOpen(augDeadline), true);
  assert.strictEqual(calendar.isDeadlineDay(augDeadline), true);
  assert.strictEqual(calendar.isTransferWindowOpen(septLate), false);
  assert.strictEqual(calendar.isDeadlineDay(septLate), false);

  // Winter window: Jan 1 to Feb 1, 2025
  const decDate = new Date(Date.UTC(2024, 11, 20)); // Dec 20, 2024
  const janDate = new Date(Date.UTC(2025, 0, 10)); // Jan 10, 2025
  const febClosed = new Date(Date.UTC(2025, 1, 5)); // Feb 5, 2025

  assert.strictEqual(calendar.isTransferWindowOpen(decDate), false);
  assert.strictEqual(calendar.isTransferWindowOpen(janDate), true);
  assert.strictEqual(calendar.getActiveTransferWindow(janDate)?.type, 'WINTER');
  assert.strictEqual(calendar.isTransferWindowOpen(febClosed), false);
});

test('SeasonCalendar: international breaks identified and block domestic match slots', () => {
  const calendar = new SeasonCalendar();

  // FIFA window: Sept 2 - Sept 10, 2024
  const intBreakDate = new Date(Date.UTC(2024, 8, 5));
  const normalDate = new Date(Date.UTC(2024, 8, 20));

  assert.strictEqual(calendar.isInternationalBreak(intBreakDate), true);
  assert.ok(calendar.getActiveInternationalBreak(intBreakDate)?.name.includes('September'));
  assert.strictEqual(calendar.isInternationalBreak(normalDate), false);

  // Match slots during international break must not allow domestic matches
  const slots = calendar.getMatchSlotsForSeason('2024/2025');
  const slotsInBreak = slots.filter(s => calendar.isInternationalBreak(s.date));
  assert.ok(slotsInBreak.length > 0);
  assert.ok(slotsInBreak.every(s => s.allowsDomestic === false));
});

test('RecoveryEngine: simulates realistic daily condition recovery scaled by naturalFitness', () => {
  const mockPlayerHighFitness: SimPlayer = {
    id: 'p1',
    name: 'Fit Player',
    primaryPosition: 'CM',
    overallRating: 85,
    potentialRating: 88,
    condition: 60,
    attributes: { naturalFitness: 90 } as any,
  };

  const mockPlayerLowFitness: SimPlayer = {
    id: 'p2',
    name: 'Unfit Player',
    primaryPosition: 'ST',
    overallRating: 80,
    potentialRating: 82,
    condition: 60,
    attributes: { naturalFitness: 20 } as any,
  };

  const results = RecoveryEngine.simulateDayRecovery([mockPlayerHighFitness, mockPlayerLowFitness], 1);

  assert.strictEqual(results.length, 2);
  // High fitness recovers more than low fitness
  assert.ok(results[0].recoveredAmount > results[1].recoveredAmount);
  assert.ok(mockPlayerHighFitness.condition > 60);
  assert.ok(mockPlayerLowFitness.condition > 60);

  // After 3 days, high fitness player reaches max 100
  RecoveryEngine.simulateDayRecovery([mockPlayerHighFitness], 3);
  assert.strictEqual(mockPlayerHighFitness.condition, 100);
});

test('RecoveryEngine: detects fixture congestion and calculates rest hours', () => {
  const matchA: Fixture = {
    id: 'm1',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 1,
    homeClubId: 'club_arsenal',
    awayClubId: 'club_chelsea',
    scheduledDate: new Date(Date.UTC(2024, 7, 17, 15, 0, 0)),
    status: 'COMPLETED',
    isVerified: true,
  };

  const matchTooClose: Fixture = {
    id: 'm2',
    competitionId: 'CL',
    season: '2024/2025',
    round: 1,
    homeClubId: 'club_arsenal',
    awayClubId: 'club_realmadrid',
    scheduledDate: new Date(Date.UTC(2024, 7, 18, 19, 45, 0)), // ~28 hours later!
    status: 'SCHEDULED',
    isVerified: false,
  };

  const congestion = RecoveryEngine.checkCongestion('club_arsenal', matchTooClose.scheduledDate as Date, [matchA]);
  assert.strictEqual(congestion.hasConflict, true);
  assert.strictEqual(congestion.severity, 'SEVERE');
  assert.ok(congestion.restHours < 48);

  const matchHealthyGap: Fixture = {
    id: 'm3',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 2,
    homeClubId: 'club_arsenal',
    awayClubId: 'club_liverpool',
    scheduledDate: new Date(Date.UTC(2024, 7, 24, 15, 0, 0)), // 7 days later
    status: 'SCHEDULED',
    isVerified: false,
  };

  const healthyCongestion = RecoveryEngine.checkCongestion('club_arsenal', matchHealthyGap.scheduledDate as Date, [matchA]);
  assert.strictEqual(healthyCongestion.hasConflict, false);
  assert.strictEqual(healthyCongestion.severity, 'NONE');
  assert.ok(healthyCongestion.restHours > 72);
});

test('FixtureScheduler: distinguishes historical records from generated fixtures', () => {
  const historicalFixture: Fixture = {
    id: 'hist_1',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 1,
    homeClubId: '985',
    awayClubId: '931',
    scheduledDate: '2024-08-16 20:00',
    status: 'COMPLETED',
    homeScore: 1,
    awayScore: 0,
    isVerified: true,
  };

  const generatedFixture: Fixture = {
    id: 'gen_1',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 25,
    homeClubId: '985',
    awayClubId: '11',
    scheduledDate: '2025-02-15 15:00',
    status: 'SCHEDULED',
    isVerified: false,
  };

  assert.strictEqual(FixtureScheduler.isHistorical(historicalFixture), true);
  assert.strictEqual(FixtureScheduler.isHistorical(generatedFixture), false);
});

test('FixtureScheduler: postpones and reschedules fixture to valid non-conflicting slot', () => {
  const calendar = new SeasonCalendar();
  const f1: Fixture = {
    id: 'fix_postpone',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 10,
    homeClubId: 'club_a',
    awayClubId: 'club_b',
    scheduledDate: new Date(Date.UTC(2024, 9, 26, 15, 0, 0)),
    status: 'SCHEDULED',
    isVerified: false,
  };

  // Postpone fixture
  const postponed = FixtureScheduler.postponeFixture(f1, 'Cup Clashes & Adverse Weather');
  assert.strictEqual(postponed.status, 'POSTPONED');
  assert.strictEqual(postponed.postponedReason, 'Cup Clashes & Adverse Weather');

  // Existing match for club_a
  const existingFixture: Fixture = {
    id: 'fix_clash',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 11,
    homeClubId: 'club_a',
    awayClubId: 'club_c',
    scheduledDate: new Date(Date.UTC(2024, 10, 2, 15, 0, 0)),
    status: 'SCHEDULED',
    isVerified: false,
  };

  // Reschedule f1
  const result = FixtureScheduler.rescheduleFixture(
    postponed,
    calendar,
    [existingFixture],
    new Date(Date.UTC(2024, 9, 27))
  );

  assert.strictEqual(result.success, true);
  assert.ok(result.newDate);
  assert.strictEqual(postponed.status, 'SCHEDULED');
  // New date must not conflict with fix_clash (min 48h)
  const restDiff = Math.abs(result.newDate!.getTime() - (existingFixture.scheduledDate as Date).getTime());
  assert.ok(restDiff >= 48 * 3600 * 1000);
});

test('WorldCalendar: advanceDay and advanceToNextMatchday with state save/load', () => {
  const startDate = new Date(Date.UTC(2024, 7, 16, 0, 0, 0));
  const worldCalendar = new WorldCalendar(startDate, '2024/2025');

  const fixtures: Fixture[] = [
    {
      id: 'f_kickoff',
      competitionId: 'GB1',
      season: '2024/2025',
      round: 1,
      homeClubId: 'c1',
      awayClubId: 'c2',
      scheduledDate: new Date(Date.UTC(2024, 7, 17, 15, 0, 0)), // Tomorrow
      status: 'SCHEDULED',
      isVerified: false,
    },
    {
      id: 'f_next_week',
      competitionId: 'GB1',
      season: '2024/2025',
      round: 2,
      homeClubId: 'c2',
      awayClubId: 'c1',
      scheduledDate: new Date(Date.UTC(2024, 7, 24, 15, 0, 0)), // Next week
      status: 'SCHEDULED',
      isVerified: false,
    },
  ];

  const players: SimPlayer[] = [
    {
      id: 'p_tired',
      name: 'Tired Player',
      primaryPosition: 'ST',
      overallRating: 80,
      potentialRating: 85,
      condition: 70,
      attributes: { naturalFitness: 75 } as any,
    },
  ];

  // Advance 1 day
  const day1 = worldCalendar.advanceDay(fixtures, players);
  assert.strictEqual(day1.currentDate.getUTCDate(), 17);
  assert.strictEqual(day1.isMatchday, true);
  assert.strictEqual(day1.fixturesToday.length, 1);
  assert.strictEqual(day1.fixturesToday[0].id, 'f_kickoff');
  assert.strictEqual(day1.isTransferWindowOpen, true);
  assert.ok(players[0].condition > 70);

  // Advance to next matchday
  const matchdayResult = worldCalendar.advanceToNextMatchday(fixtures, players);
  assert.strictEqual(matchdayResult.result.isMatchday, true);
  assert.strictEqual(matchdayResult.result.fixturesToday.length, 1);
  assert.strictEqual(matchdayResult.result.fixturesToday[0].id, 'f_next_week');
  assert.strictEqual(matchdayResult.result.currentDate.getUTCDate(), 24);

  // Test state serialization and reloading
  const savedState = worldCalendar.serializeState();
  const reloadedCalendar = new WorldCalendar();
  reloadedCalendar.loadState(savedState);

  assert.strictEqual(reloadedCalendar.currentDate.toISOString(), worldCalendar.currentDate.toISOString());
  assert.strictEqual(reloadedCalendar.currentSeason, worldCalendar.currentSeason);
});
