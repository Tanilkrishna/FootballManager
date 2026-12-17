import test from 'node:test';
import assert from 'node:assert';
import { MatchSimulator, calculateOvr } from '../dist/index.js';
import type { PlayerAttributes, SimPlayer, TeamLineup } from '../dist/index.js';

function createMockAttributes(base: number = 80): PlayerAttributes {
  return {
    ballControl: base,
    crossing: base,
    curve: base,
    dribbling: base,
    finishing: base,
    freeKickAccuracy: base,
    headingAccuracy: base,
    longPassing: base,
    longShots: base,
    marking: base,
    penalties: base,
    shortPassing: base,
    shotPower: base,
    slidingTackle: base,
    standingTackle: base,
    volleys: base,
    aggression: base,
    anticipation: base,
    composure: base,
    concentration: base,
    decisions: base,
    determination: base,
    flair: base,
    leadership: base,
    offTheBall: base,
    positioning: base,
    teamwork: base,
    vision: base,
    workRateAttacking: base,
    workRateDefending: base,
    acceleration: base,
    agility: base,
    balance: base,
    jumpingReach: base,
    naturalFitness: base,
    pace: base,
    stamina: base,
    strength: base,
    gkDiving: 10,
    gkHandling: 10,
    gkKicking: 10,
    gkPositioning: 10,
    gkReflexes: 10,
    gkOneOnOnes: 10,
    injuryProneness: 20,
    consistency: 80,
    bigMatchTemperament: 85,
    controversy: 10,
    ambition: 85,
    loyalty: 80,
  };
}

function createMockLineup(clubId: string, name: string, baseOvr: number): TeamLineup {
  const positions = ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CAM', 'LW', 'RW', 'ST'] as const;
  const starters: SimPlayer[] = positions.map((pos, idx) => {
    const attrs = createMockAttributes(baseOvr);
    if (pos === 'GK') {
      attrs.gkReflexes = baseOvr;
      attrs.gkDiving = baseOvr;
      attrs.gkPositioning = baseOvr;
      attrs.gkHandling = baseOvr;
    }
    return {
      id: `${clubId}_p${idx}`,
      name: `${name} Player ${idx + 1}`,
      primaryPosition: pos,
      overallRating: baseOvr,
      potentialRating: baseOvr + 5,
      condition: 100,
      attributes: attrs,
    };
  });

  return {
    clubId,
    clubName: name,
    tactics: {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    },
    starters,
    substitutes: [],
  };
}

test('Deterministic Match Simulation returns identical results with identical seed', () => {
  const home = createMockLineup('club_a', 'Arsenal', 85);
  const away = createMockLineup('club_b', 'Chelsea', 82);
  const seed = 133742;

  const result1 = MatchSimulator.simulate(home, away, seed);
  const result2 = MatchSimulator.simulate(home, away, seed);

  assert.strictEqual(result1.stats.homeScore, result2.stats.homeScore);
  assert.strictEqual(result1.stats.awayScore, result2.stats.awayScore);
  assert.strictEqual(result1.stats.homeShots, result2.stats.homeShots);
  assert.strictEqual(result1.stats.awayShots, result2.stats.awayShots);
  assert.strictEqual(result1.events.length, result2.events.length);

  for (let i = 0; i < result1.events.length; i++) {
    assert.strictEqual(result1.events[i].minute, result2.events[i].minute);
    assert.strictEqual(result1.events[i].type, result2.events[i].type);
    assert.strictEqual(result1.events[i].primaryPlayerId, result2.events[i].primaryPlayerId);
  }
});

test('calculateOvr yields 1-100 bounded values based on positional weights', () => {
  const strikerAttrs = createMockAttributes(88);
  strikerAttrs.finishing = 95;
  strikerAttrs.composure = 90;
  const ovr = calculateOvr(strikerAttrs, 'ST');
  assert(ovr >= 85 && ovr <= 100, `Expected OVR between 85 and 100, got ${ovr}`);
});
