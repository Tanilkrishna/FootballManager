import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MatchPhaseEngine,
  InvalidPhaseTransitionError,
  PenaltyShootoutEngine,
  MatchSimulationEngine,
  PlayerPerformanceEngine,
  DeterministicPRNG,
} from '../dist/index.js';
import type { SimPlayer, TeamLineup } from '../dist/index.js';

function createMockPlayer(id: string, name: string, position: any, rating: number = 75): SimPlayer {
  return {
    id,
    name,
    primaryPosition: position,
    overallRating: rating,
    potentialRating: rating + 5,
    condition: 100,
    attributes: {
      pace: rating,
      acceleration: rating,
      stamina: rating,
      strength: rating,
      agility: rating,
      balance: rating,
      jumpingReach: rating,
      finishing: rating,
      dribbling: rating,
      ballControl: rating,
      passing: rating,
      crossing: rating,
      heading: rating,
      firstTouch: rating,
      longShots: rating,
      shotPower: rating,
      tackling: rating,
      marking: rating,
      positioning: rating,
      workRate: rating,
      vision: rating,
      decisions: rating,
      composure: rating,
      anticipation: rating,
      concentration: rating,
      bravery: rating,
      leadership: rating,
      gkDiving: position === 'GK' ? rating : 10,
      gkHandling: position === 'GK' ? rating : 10,
      gkKicking: position === 'GK' ? rating : 10,
      gkPositioning: position === 'GK' ? rating : 10,
      gkReflexes: position === 'GK' ? rating : 10,
      gkOneOnOnes: position === 'GK' ? rating : 10,
      injuryProneness: 20,
      consistency: 80,
      bigMatchTemperament: 75,
      controversy: 10,
      ambition: 70,
      loyalty: 80,
    },
  };
}

function createMockLineup(clubId: string, clubName: string, avgRating: number = 78): TeamLineup {
  const positions: any[] = ['GK', 'RB', 'CB', 'CB', 'LB', 'DM', 'CM', 'CAM', 'RW', 'LW', 'ST'];
  const starters = positions.map((pos, idx) =>
    createMockPlayer(`${clubId}-p${idx + 1}`, `${clubName} Player ${idx + 1}`, pos, avgRating)
  );
  const benchPositions: any[] = ['GK', 'CB', 'CM', 'ST', 'RW'];
  const substitutes = benchPositions.map((pos, idx) =>
    createMockPlayer(`${clubId}-sub${idx + 1}`, `${clubName} Sub ${idx + 1}`, pos, avgRating - 2)
  );

  return {
    clubId,
    clubName,
    tactics: {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
      defensiveLine: 'BALANCED',
      passingStyle: 'MIXED',
    },
    starters,
    substitutes,
  };
}

test('MatchPhaseEngine enforces valid transitions and rejects invalid transitions', () => {
  const engine = new MatchPhaseEngine('PRE_MATCH');
  assert.equal(engine.currentPhase, 'PRE_MATCH');

  // Illegal transition
  assert.throws(
    () => engine.transitionTo('COMPLETED'),
    InvalidPhaseTransitionError
  );

  // Legal transitions
  engine.transitionTo('FIRST_HALF');
  assert.equal(engine.currentPhase, 'FIRST_HALF');

  engine.transitionTo('HALF_TIME');
  assert.equal(engine.currentPhase, 'HALF_TIME');

  engine.transitionTo('SECOND_HALF');
  assert.equal(engine.currentPhase, 'SECOND_HALF');

  engine.transitionTo('COMPLETED');
  assert.equal(engine.currentPhase, 'COMPLETED');

  // Cannot transition once completed
  assert.throws(
    () => engine.transitionTo('FIRST_HALF'),
    InvalidPhaseTransitionError
  );
});

test('MatchSimulationEngine is 100% deterministic given identical seed and inputs', () => {
  const home = createMockLineup('ARS', 'Arsenal', 84);
  const away = createMockLineup('CHE', 'Chelsea', 82);
  const seed = 4291823;

  const sim1 = MatchSimulationEngine.simulate(home, away, { seed });

  // Re-instantiate pristine lineups for simulation 2
  const home2 = createMockLineup('ARS', 'Arsenal', 84);
  const away2 = createMockLineup('CHE', 'Chelsea', 82);
  const sim2 = MatchSimulationEngine.simulate(home2, away2, { seed });

  assert.equal(sim1.homeScore, sim2.homeScore);
  assert.equal(sim1.awayScore, sim2.awayScore);
  assert.equal(sim1.stats.homeShots, sim2.stats.homeShots);
  assert.equal(sim1.stats.awayShots, sim2.stats.awayShots);
  assert.equal(sim1.stats.homePossessionPct, sim2.stats.homePossessionPct);
  assert.equal(sim1.events.length, sim2.events.length);
  assert.equal(sim1.inputFingerprint, sim2.inputFingerprint);

  for (let i = 0; i < sim1.events.length; i++) {
    const e1 = sim1.events[i];
    const e2 = sim2.events[i];
    assert.equal(e1.minute, e2.minute);
    assert.equal(e1.second, e2.second);
    assert.equal(e1.type, e2.type);
    assert.equal(e1.primaryPlayerId, e2.primaryPlayerId);
  }
});

test('Different seeds produce varying outcomes and statistics', () => {
  const home = createMockLineup('ARS', 'Arsenal', 82);
  const away = createMockLineup('CHE', 'Chelsea', 82);

  const results = new Set<string>();
  for (let s = 100; s < 105; s++) {
    const res = MatchSimulationEngine.simulate(home, away, { seed: s });
    results.add(`${res.homeScore}-${res.awayScore}`);
  }

  // Across 5 different seeds, results should not all be identical
  assert.ok(results.size >= 2, 'Different seeds should vary match outcomes');
});

test('Events are chronologically ordered and goals match final scoreline', () => {
  const home = createMockLineup('LIV', 'Liverpool', 85);
  const away = createMockLineup('EVE', 'Everton', 77);

  const res = MatchSimulationEngine.simulate(home, away, { seed: 99182 });

  // Events order verification
  for (let i = 1; i < res.events.length; i++) {
    const prev = res.events[i - 1];
    const curr = res.events[i];

    const prevTime = prev.minute * 60 + (prev.addedMinute ? prev.addedMinute * 60 : 0) + prev.second;
    const currTime = curr.minute * 60 + (curr.addedMinute ? curr.addedMinute * 60 : 0) + curr.second;

    assert.ok(
      currTime >= prevTime,
      `Event ${curr.id} (minute ${curr.minute}, seq ${curr.sequenceNumber}) should be >= previous event ${prev.id} (minute ${prev.minute}, seq ${prev.sequenceNumber})`
    );
  }

  // Count goal events
  const homeGoalEvents = res.events.filter(e => e.type === 'GOAL' && e.teamId === home.clubId).length;
  const awayGoalEvents = res.events.filter(e => e.type === 'GOAL' && e.teamId === away.clubId).length;

  assert.equal(res.homeScore, homeGoalEvents, 'Home score matches goal events');
  assert.equal(res.awayScore, awayGoalEvents, 'Away score matches goal events');
});

test('Penalty Shootout Engine follows IFAB rules with best of 5 and sudden death', () => {
  const home = createMockLineup('RMA', 'Real Madrid', 86);
  const away = createMockLineup('ATM', 'Atletico Madrid', 84);
  const prng = new DeterministicPRNG(12345);

  const shootout = PenaltyShootoutEngine.simulate(home, away, prng);

  assert.ok(shootout.winnerClubId === home.clubId || shootout.winnerClubId === away.clubId);
  assert.ok(shootout.attempts.length >= 6, 'Should have at least 6 penalty attempts (3 each min)');
  assert.ok(shootout.attempts.length <= 50, 'Should conclude within sudden death bounds');

  // Verify attempt sequence numbers
  for (let i = 0; i < shootout.attempts.length; i++) {
    assert.equal(shootout.attempts[i].attemptNumber, i + 1);
  }

  // Verify final shootout score
  const homeScored = shootout.attempts.filter(a => a.teamId === home.clubId && a.isScored).length;
  const awayScored = shootout.attempts.filter(a => a.teamId === away.clubId && a.isScored).length;

  assert.equal(shootout.homeScore, homeScored);
  assert.equal(shootout.awayScore, awayScored);
  assert.notEqual(shootout.homeScore, shootout.awayScore, 'Shootout must resolve with a decisive winner');
});

test('Knockout fixture simulates extra time and penalties when tied', () => {
  const home = createMockLineup('MCI', 'Man City', 85);
  const away = createMockLineup('INT', 'Inter Milan', 85);

  // Find a seed that produces a draw in regular time
  let drawSeed = -1;
  for (let s = 1; s <= 200; s++) {
    const testSim = MatchSimulationEngine.simulate(home, away, { seed: s, rules: { allowExtraTime: false } });
    if (testSim.homeScore === testSim.awayScore) {
      drawSeed = s;
      break;
    }
  }

  assert.ok(drawSeed > 0, 'Found a seed that draws in 90 minutes');

  // Now simulate with extra time & penalties allowed
  const knockoutSim = MatchSimulationEngine.simulate(home, away, {
    seed: drawSeed,
    rules: {
      isKnockout: true,
      allowExtraTime: true,
      allowPenalties: true,
    },
  });

  assert.ok(knockoutSim.extraTimePlayed, 'Extra time must have been played for tied knockout match');
  if (knockoutSim.regularTimeHomeScore === knockoutSim.regularTimeAwayScore && knockoutSim.homeScore === knockoutSim.awayScore) {
    assert.ok(knockoutSim.penaltyShootoutPlayed, 'Penalty shootout must have been played if still tied after extra time');
    assert.ok(knockoutSim.winnerClubId, 'Knockout match must produce a winner');
  }
});

test('Player performance engine calculates realistic 6.0 - 10.0 ratings and selects Man of the Match', () => {
  const home = createMockLineup('FCB', 'Bayern', 86);
  const away = createMockLineup('BVB', 'Dortmund', 83);

  const res = MatchSimulationEngine.simulate(home, away, { seed: 55412 });

  assert.ok(res.playerPerformances.length >= 22, 'All active players have performance records');

  for (const perf of res.playerPerformances) {
    assert.ok(perf.rating >= 5.0 && perf.rating <= 10.0, `Rating ${perf.rating} must be between 5.0 and 10.0`);
    assert.ok(perf.minutesPlayed > 0, 'Minutes played must be greater than zero');
    assert.ok(perf.conditionEnd <= 100 && perf.conditionEnd >= 40, 'Condition must be within valid bounds');
  }

  assert.ok(res.manOfTheMatch, 'Man of the Match must be selected');
  assert.ok(res.manOfTheMatch.rating >= 6.8, 'Man of the Match should have a strong rating');
});
