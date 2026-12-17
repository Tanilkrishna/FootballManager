import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MatchSimulationEngine,
  InteractiveMatchSession,
  calculateEffectiveSectorRating,
  computePossessionSplit,
  getTacticalFamiliarityMultiplier,
  getPositionSuitabilityMultiplier,
} from '../dist/index.js';
import type { InMatchPlayer, Position, SimPlayer, TacticalSetup, TeamLineup } from '../dist/index.js';

function makePlayer(id: string, pos: Position, ovr = 78): SimPlayer {
  return {
    id,
    name: `Player ${id}`,
    clubId: 'club_h',
    primaryPosition: pos,
    secondaryPositions: [],
    overallRating: ovr,
    potential: ovr + 2,
    age: 25,
    nationality: 'England',
    condition: 100,
    sharpness: 85,
    morale: 75,
    attributes: {
      finishing: ovr,
      composure: ovr,
      shotPower: ovr,
      ballControl: ovr,
      shortPassing: ovr,
      vision: ovr,
      tackling: ovr,
      marking: ovr,
      stamina: 80,
      pace: 76,
      gkReflexes: pos === 'GK' ? ovr : 25,
      gkPositioning: pos === 'GK' ? ovr : 25,
      gkHandling: pos === 'GK' ? ovr : 25,
    },
  } as unknown as SimPlayer;
}

function makeLineup(clubId: string, tactics: TacticalSetup, ovr = 78, fam?: number): TeamLineup {
  const positions: Position[] = ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CM', 'LW', 'ST', 'RW'];
  const starters = positions.map((pos, i) => makePlayer(`${clubId}_p${i}`, pos, ovr));
  starters.forEach((p) => { p.clubId = clubId; });
  return {
    clubId,
    clubName: `Club ${clubId}`,
    tactics,
    starters,
    substitutes: [makePlayer(`${clubId}_sub1`, 'CM', ovr - 2), makePlayer(`${clubId}_sub2`, 'ST', ovr - 2)],
    captainId: starters[2].id,
    tacticalFamiliarity: fam,
  };
}

test('S9.8: Tactical Engine Connected Effects & Safeguards', async (t) => {
  await t.test('1. Neutral/default settings preserve deterministic baseline repeatability', () => {
    const baseTactics: TacticalSetup = {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
      defensiveLine: 'BALANCED',
      width: 'BALANCED',
      passingStyle: 'MIXED',
      counterAttack: false,
      buildUp: 'MIXED',
    };
    const home = makeLineup('h', baseTactics, 80);
    const away = makeLineup('a', { ...baseTactics }, 80);
    const r1 = MatchSimulationEngine.simulate(home, away, { seed: 1337, fixtureId: 'f1' });
    const r2 = MatchSimulationEngine.simulate(home, away, { seed: 1337, fixtureId: 'f1' });
    assert.equal(r1.homeScore, r2.homeScore);
    assert.equal(r1.awayScore, r2.awayScore);
    assert.equal(r1.stats.homeShots, r2.stats.homeShots);
    assert.equal(r1.stats.homePossessionPct, r2.stats.homePossessionPct);
  });

  await t.test('2. Build-up PATIENT vs FAST_TRANSITION alters possession and shot volume across 20 seeds', () => {
    const patientTactics: TacticalSetup = {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
      buildUp: 'PATIENT',
    };
    const fastTactics: TacticalSetup = {
      ...patientTactics,
      buildUp: 'FAST_TRANSITION',
    };
    const neutralAway = makeLineup('a', {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    }, 78);

    let patientPoss = 0;
    let fastPoss = 0;
    let patientShots = 0;
    let fastShots = 0;
    for (let s = 1; s <= 20; s++) {
      const rPat = MatchSimulationEngine.simulate(makeLineup('h', patientTactics, 78), neutralAway, { seed: s * 97 });
      const rFast = MatchSimulationEngine.simulate(makeLineup('h', fastTactics, 78), neutralAway, { seed: s * 97 });
      patientPoss += rPat.stats.homePossessionPct;
      fastPoss += rFast.stats.homePossessionPct;
      patientShots += rPat.stats.homeShots;
      fastShots += rFast.stats.homeShots;
    }
    assert.ok(patientPoss > fastPoss, `Expected PATIENT poss (${patientPoss}) > FAST_TRANSITION poss (${fastPoss})`);
    assert.ok(fastShots > patientShots, `Expected FAST_TRANSITION shots (${fastShots}) > PATIENT shots (${patientShots})`);
  });

  await t.test('3. Counterattack + Defensive Transition COUNTER_PRESS vs REGROUP produce measurable tradeoffs', () => {
    const counterTactics: TacticalSetup = {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
      counterAttack: true,
      defensiveTransition: 'COUNTER_PRESS',
    };
    const regroupTactics: TacticalSetup = {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
      counterAttack: false,
      defensiveTransition: 'REGROUP',
    };
    const highLineAway = makeLineup('a', {
      formation: '4-3-3',
      mentality: 'ATTACKING',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
      defensiveLine: 'HIGH',
    }, 78);

    let counterShots = 0;
    let regroupShots = 0;
    let counterFouls = 0;
    let regroupFouls = 0;
    for (let s = 1; s <= 20; s++) {
      const rc = MatchSimulationEngine.simulate(makeLineup('h', counterTactics, 78), highLineAway, { seed: s * 53 });
      const rr = MatchSimulationEngine.simulate(makeLineup('h', regroupTactics, 78), highLineAway, { seed: s * 53 });
      counterShots += rc.stats.homeShots;
      regroupShots += rr.stats.homeShots;
      counterFouls += rc.stats.homeFouls;
      regroupFouls += rr.stats.homeFouls;
    }
    assert.ok(counterShots > regroupShots, `Expected counter+press shots (${counterShots}) > regroup shots (${regroupShots})`);
    assert.ok(counterFouls >= regroupFouls, `Expected counter_press fouls (${counterFouls}) >= regroup fouls (${regroupFouls})`);
  });

  await t.test('4. Position suitability penalty & tactical familiarity bounds', () => {
    const gkOutOfPos: InMatchPlayer = {
      ...makePlayer('gk1', 'GK', 85),
      condition: 100,
      yellowCards: 0,
      isSentOff: false,
      isOnField: true,
      activePosition: 'CM',
    };
    const naturalCm: InMatchPlayer = {
      ...makePlayer('cm1', 'CM', 85),
      condition: 100,
      yellowCards: 0,
      isSentOff: false,
      isOnField: true,
      activePosition: 'CM',
    };
    assert.ok(getPositionSuitabilityMultiplier(gkOutOfPos, 'CM') < 0.6);
    assert.equal(getPositionSuitabilityMultiplier(naturalCm, 'CM'), 1.0);
    assert.ok(
      calculateEffectiveSectorRating([gkOutOfPos], ['CM']) <
        calculateEffectiveSectorRating([naturalCm], ['CM'])
    );

    const famLow = getTacticalFamiliarityMultiplier(makeLineup('h', { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' }, 78, 0));
    const famNeutral = getTacticalFamiliarityMultiplier(makeLineup('h', { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' }, 78, undefined));
    const famHigh = getTacticalFamiliarityMultiplier(makeLineup('h', { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' }, 78, 100));
    assert.equal(famNeutral, 1.0);
    assert.ok(famLow >= 0.94 && famLow < 1.0);
    assert.ok(famHigh <= 1.04 && famHigh > 1.0);

    const narrowSplit = computePossessionSplit(
      [naturalCm],
      [naturalCm],
      { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED', width: 'NARROW' },
      { formation: '4-3-3', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED', width: 'WIDE' }
    );
    assert.ok(narrowSplit.homePossessionPct > 50);
  });

  await t.test('5. Interactive live tactical change preserves already completed minutes', () => {
    const tactics: TacticalSetup = {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
    };
    const session = InteractiveMatchSession.create(
      makeLineup('h', tactics, 78),
      makeLineup('a', tactics, 78),
      {
        careerId: 'c1',
        fixtureId: 'f1',
        seed: 4242,
      }
    );
    session.advanceMinutes(30);
    const eventsAt30 = session.getSnapshot().events.map((e) => e.id);
    session.applyTacticalChange('h', { mentality: 'ATTACKING', counterAttack: true, width: 'WIDE' });
    session.advanceMinutes(15);
    const eventsAt45 = session.getSnapshot().events;
    for (const oldId of eventsAt30) {
      assert.ok(eventsAt45.some((e) => e.id === oldId), `Historical event ${oldId} must be preserved`);
    }
  });
});
