import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardEngine } from '../dist/index.js';
import type { SimClub } from '../dist/index.js';

test('S10.7 Board Expectations & Supporter Confidence Suite', async (t) => {
  await t.test('1. Supporter confidence initializes independently and updates idempotently', () => {
    const club: SimClub = { id: 'c1', name: 'Test FC', shortName: 'TFC', competitionId: 'PL', reputation: 75 };
    const boardState = BoardEngine.createInitialBoardState({
      stintId: 'stint_1', club, season: '2024/2025',
      leagueStandings: [], competitions: [], clubPlayers: [],
    });
    assert.equal(boardState.confidence, 60);
    assert.equal(boardState.supporterConfidence, 65);

    const applied1 = BoardEngine.updateSupporterConfidence({
      boardState, eventKey: 'sup_m1', date: '2024-09-14', reason: 'Victory vs Rival (3-0)', delta: 4,
    });
    const applied2 = BoardEngine.updateSupporterConfidence({
      boardState, eventKey: 'sup_m1', date: '2024-09-14', reason: 'Victory vs Rival (3-0)', delta: 4,
    });
    assert.equal(applied1, true);
    assert.equal(applied2, false);
    assert.equal(boardState.supporterConfidence, 69);
    assert.equal(boardState.confidence, 60); // Board confidence remains distinct
  });

  await t.test('2. Legacy BoardState without supporterConfidence hydrates safely', () => {
    const legacyBoard: any = {
      stintId: 'stint_old', clubId: 'c1', confidence: 72, matchesEvaluatedInStint: 5,
      objectives: [], evaluations: [], completedEvaluationIds: [], pendingRenewalOffer: null,
    };
    const sup = BoardEngine.ensureSupporterState(legacyBoard);
    assert.equal(sup, 65);
    assert.ok(Array.isArray(legacyBoard.supporterReasons));
  });
});
