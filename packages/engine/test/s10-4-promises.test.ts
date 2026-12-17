import test from 'node:test';
import assert from 'node:assert/strict';
import { PromiseEngine } from '../dist/index.js';
import type { SimPlayer, Fixture, PlayerContract, PlayerPromise } from '../dist/index.js';

function makePlayer(id: string, overrides: Partial<SimPlayer> = {}): SimPlayer {
  return {
    id,
    name: `Player ${id}`,
    primaryPosition: 'CM',
    overallRating: 78,
    potentialRating: 82,
    condition: 100,
    morale: 70,
    clubId: 'club_1',
    attributes: {
      ballControl: 70, crossing: 70, curve: 70, dribbling: 70, finishing: 70,
      freeKickAccuracy: 70, headingAccuracy: 70, longPassing: 70, longShots: 70,
      marking: 70, penalties: 70, shortPassing: 70, shotPower: 70,
      slidingTackle: 70, standingTackle: 70, volleys: 70,
      aggression: 65, anticipation: 70, composure: 70, concentration: 70,
      decisions: 70, determination: 75, flair: 70, leadership: 65,
      offTheBall: 70, positioning: 70, teamwork: 75, vision: 70,
      workRateAttacking: 70, workRateDefending: 70,
      acceleration: 70, agility: 70, balance: 70, jumpingReach: 70,
      naturalFitness: 70, pace: 70, stamina: 70, strength: 70,
      gkDiving: 10, gkHandling: 10, gkKicking: 10, gkPositioning: 10,
      gkReflexes: 10, gkOneOnOnes: 10,
      injuryProneness: 20, consistency: 75, bigMatchTemperament: 70,
      controversy: 20, ambition: 70, loyalty: 70,
    },
    ...overrides,
  };
}

test('S10.4 Playing-Time Expectations & Player Promises Suite', async (t) => {
  await t.test('1. Playing-time tracking is idempotent and does not punish unavailable players', () => {
    const pInjured = makePlayer('p_inj', { isInjured: true });
    const pFit = makePlayer('p_fit');
    const fixture: Fixture = {
      id: 'fix_pt_1', competitionId: 'comp_1', season: '2024/2025', round: 1,
      homeClubId: 'club_1', awayClubId: 'club_2', scheduledDate: '2024-09-10',
      status: 'COMPLETED', homeScore: 1, awayScore: 0, isVerified: true,
    };
    const contracts = new Map<string, PlayerContract>();

    PromiseEngine.recordFixturePlayingTime({
      fixture, squad: [pInjured, pFit], performances: [], contractsByPlayerId: contracts, currentDate: '2024-09-10',
    });
    // Repeat call must be idempotent
    PromiseEngine.recordFixturePlayingTime({
      fixture, squad: [pInjured, pFit], performances: [], contractsByPlayerId: contracts, currentDate: '2024-09-10',
    });

    assert.equal(pInjured.playingTimeStats!.unavailableFixtures, 1);
    assert.equal(pInjured.playingTimeStats!.consecutiveOmissions, 0);
    assert.equal(pFit.playingTimeStats!.eligibleFixtures, 1);
    assert.equal(pFit.playingTimeStats!.consecutiveOmissions, 1);
  });

  await t.test('2. Promise lifecycle: ACTIVE -> FULFILLED from actual starts and terminal state cannot re-resolve', () => {
    const promises: PlayerPromise[] = [];
    const p1 = makePlayer('p_1');
    const tracker = PromiseEngine.ensurePlayingTimeTracker(p1, '2024/2025');

    const { created, promise } = PromiseEngine.createPromise({
      promises, playerId: 'p_1', clubId: 'club_1', type: 'PLAYING_TIME',
      createdDate: '2024-09-01', durationDays: 30, targetValue: 3,
    });
    assert.equal(created, true);

    // Duplicate active promise creation is prevented
    const dup = PromiseEngine.createPromise({
      promises, playerId: 'p_1', clubId: 'club_1', type: 'PLAYING_TIME',
      createdDate: '2024-09-02', durationDays: 30, targetValue: 3,
    });
    assert.equal(dup.created, false);

    tracker.starts = 3;
    const resolved = PromiseEngine.evaluatePromises({
      promises,
      playersById: new Map([['p_1', p1]]),
      contractsByPlayerId: new Map(),
      transferListedPlayerIds: new Set(),
      loanedOutPlayerIds: new Set(),
      currentDate: '2024-09-20',
    });
    assert.equal(resolved.length, 1);
    assert.equal(promise.status, 'FULFILLED');

    // Evaluating again past deadline cannot break an already FULFILLED promise
    const resolvedAgain = PromiseEngine.evaluatePromises({
      promises,
      playersById: new Map([['p_1', p1]]),
      contractsByPlayerId: new Map(),
      transferListedPlayerIds: new Set(),
      loanedOutPlayerIds: new Set(),
      currentDate: '2024-11-01',
    });
    assert.equal(resolvedAgain.length, 0);
    assert.equal(promise.status, 'FULFILLED');
  });

  await t.test('3. Expired unfulfilled promise transitions to BROKEN and reduces morale', () => {
    const promises: PlayerPromise[] = [];
    const p2 = makePlayer('p_2', { morale: 75 });
    PromiseEngine.ensurePlayingTimeTracker(p2, '2024/2025');

    const { promise } = PromiseEngine.createPromise({
      promises, playerId: 'p_2', clubId: 'club_1', type: 'PLAYING_TIME',
      createdDate: '2024-09-01', durationDays: 30, targetValue: 4,
    });

    const resolved = PromiseEngine.evaluatePromises({
      promises,
      playersById: new Map([['p_2', p2]]),
      contractsByPlayerId: new Map(),
      transferListedPlayerIds: new Set(),
      loanedOutPlayerIds: new Set(),
      currentDate: '2024-10-05',
    });
    assert.equal(resolved.length, 1);
    assert.equal(promise.status, 'BROKEN');
    assert.ok(p2.morale! < 75);
  });
});
