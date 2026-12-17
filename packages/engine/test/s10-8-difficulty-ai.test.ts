import test from 'node:test';
import assert from 'node:assert/strict';
import { DifficultyConfigEngine, BoardEngine } from '../dist/index.js';
import type { SimClub } from '../dist/index.js';

test('S10.8 Difficulty Modes & Intelligent AI Suite', async (t) => {
  await t.test('1. Legacy or missing difficulty normalizes safely to STANDARD', () => {
    assert.equal(DifficultyConfigEngine.normalizeLevel(undefined), 'STANDARD');
    assert.equal(DifficultyConfigEngine.normalizeLevel('INVALID'), 'STANDARD');
    assert.equal(DifficultyConfigEngine.normalizeLevel('EXPERT'), 'EXPERT');

    const std = DifficultyConfigEngine.getModifiers(undefined);
    assert.equal(std.boardPatienceMultiplier, 1.0);
    assert.equal(std.relationshipChallenge, 1.0);
  });

  await t.test('2. Higher difficulty creates stricter board evaluation without rigging match results', () => {
    const club: SimClub = { id: 'c1', name: 'Test FC', shortName: 'TFC', competitionId: 'PL', reputation: 85 };
    const standings = Array.from({ length: 20 }, (_, i) => ({
      position: i + 1,
      clubId: i === 14 ? 'c1' : `other_${i}`,
      clubName: `Club ${i}`,
      played: 10, won: 2, drawn: 2, lost: 6, goalsFor: 8, goalsAgainst: 18,
      goalDifference: -10, points: 8, form: ['L', 'L', 'D', 'L', 'L'] as ('W' | 'D' | 'L')[],
    }));

    const bBeg = BoardEngine.createInitialBoardState({
      stintId: 's_beg', club, season: '2024/2025', leagueStandings: standings, competitions: [], clubPlayers: [],
    });
    const bExp = BoardEngine.createInitialBoardState({
      stintId: 's_exp', club, season: '2024/2025', leagueStandings: standings, competitions: [], clubPlayers: [],
    });

    BoardEngine.evaluate({
      boardState: bBeg, evaluationId: 'e1', date: '2024-11-01', type: 'MONTHLY',
      standings, recentFixtures: [], managerWeeklyWageEur: 20000, matchesManagedInStint: 10,
      boardPatienceMultiplier: DifficultyConfigEngine.getModifiers('BEGINNER').boardPatienceMultiplier,
    });
    BoardEngine.evaluate({
      boardState: bExp, evaluationId: 'e1', date: '2024-11-01', type: 'MONTHLY',
      standings, recentFixtures: [], managerWeeklyWageEur: 20000, matchesManagedInStint: 10,
      boardPatienceMultiplier: DifficultyConfigEngine.getModifiers('EXPERT').boardPatienceMultiplier,
    });

    assert.ok(bExp.confidence < bBeg.confidence);
  });
});
