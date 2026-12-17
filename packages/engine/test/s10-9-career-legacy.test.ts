import test from 'node:test';
import assert from 'node:assert/strict';
import { LegacyAchievementsEngine } from '../dist/index.js';
import type { CareerAchievement, CareerHistoryEntry, HumanManagerIdentity } from '../dist/index.js';

const manager: HumanManagerIdentity = {
  id: 'mgr_1', name: 'Test Boss', nationality: 'ENG', birthDate: '1985-01-01',
  age: 40, experienceYears: 3, reputation: 70, tacticalPhilosophy: 'BALANCED',
  preferredFormations: ['4-3-3'], employmentStatus: 'EMPLOYED',
  currentClubId: 'c1', jobSecurity: 'SECURE', retiredAt: null,
  isSimulated: true, dataSource: 'SIMULATION_INITIALIZED',
};

test('S10.9 Career Records, Achievements & Hall of Fame Suite', async (t) => {
  await t.test('1. Match milestones unlock idempotently without duplication on reload/retry', () => {
    const history: CareerHistoryEntry[] = [{
      stintId: 's1', managerId: 'mgr_1', clubId: 'c1', clubName: 'Club 1',
      competitionId: 'PL', startDate: '2024-08-01', endDate: null, exitReason: null,
      contractId: 'ctr_1', matchesManaged: 1, wins: 1, draws: 0, losses: 0,
      goalsFor: 2, goalsAgainst: 0, trophiesWon: [], promotions: 0, relegations: 0,
      recordedMatchIds: ['f1'],
    }];
    const achievements: CareerAchievement[] = [];

    const first = LegacyAchievementsEngine.evaluateMatchMilestones({
      history, achievements, stintId: 's1', clubId: 'c1', season: '2024/2025',
      date: '2024-08-18', goalsFor: 2, goalsAgainst: 0,
    });
    assert.equal(first.length, 2); // first_win + first_clean_sheet

    // Retry must not duplicate
    const retry = LegacyAchievementsEngine.evaluateMatchMilestones({
      history, achievements, stintId: 's1', clubId: 'c1', season: '2024/2025',
      date: '2024-08-18', goalsFor: 2, goalsAgainst: 0,
    });
    assert.equal(retry.length, 0);
    assert.equal(achievements.length, 2);
  });

  await t.test('2. Hall of Fame summary computes deterministic career-local score and tier', () => {
    const history: CareerHistoryEntry[] = [{
      stintId: 's1', managerId: 'mgr_1', clubId: 'c1', clubName: 'Club 1',
      competitionId: 'PL', startDate: '2024-08-01', endDate: null, exitReason: null,
      contractId: 'ctr_1', matchesManaged: 38, wins: 25, draws: 8, losses: 5,
      goalsFor: 72, goalsAgainst: 30, trophiesWon: ['Premier League'], promotions: 0, relegations: 0,
      recordedMatchIds: [],
    }];
    const achievements: CareerAchievement[] = [
      { id: 'ach_first_win', stintId: 's1', clubId: 'c1', season: '2024/2025', date: '2024-08-18', type: 'MILESTONE', title: 'First Win' },
    ];
    const hof = LegacyAchievementsEngine.computeHallOfFameSummary(history, achievements, manager);
    assert.ok(hof.totalScore >= 300);
    assert.equal(hof.careerTotals.trophies, 1);
    assert.equal(hof.careerTotals.wins, 25);
  });
});
