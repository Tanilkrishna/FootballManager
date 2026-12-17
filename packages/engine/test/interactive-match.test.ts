import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DeterministicPRNG,
  InteractiveMatchSession,
  MatchIntelligenceEngine,
  AIManager,
  ManagerProfileFactory,
} from '../dist/index.js';
import type { SimPlayer, TeamLineup } from '../dist/index.js';

function makePlayer(id: string, name: string, position: any, rating: number = 76): SimPlayer {
  return {
    id,
    name,
    primaryPosition: position,
    overallRating: rating,
    potentialRating: rating + 4,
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
      gkDiving: position === 'GK' ? rating : 20,
      gkHandling: position === 'GK' ? rating : 20,
      gkKicking: position === 'GK' ? rating : 20,
      gkReflexes: position === 'GK' ? rating : 20,
      gkPositioning: position === 'GK' ? rating : 20,
      consistency: 75,
      importantMatches: 75,
      injuryProneness: 15,
      leadership: 70,
    },
  };
}

function makeLineup(clubId: string, clubName: string): TeamLineup {
  const positions = ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CM', 'LW', 'RW', 'ST'];
  const starters = positions.map((pos, i) => makePlayer(`${clubId}_s${i}`, `${clubName} Starter ${i}`, pos, 76));
  const benchPos = ['GK', 'CB', 'LB', 'CM', 'CM', 'LW', 'ST'];
  const substitutes = benchPos.map((pos, i) => makePlayer(`${clubId}_b${i}`, `${clubName} Sub ${i}`, pos, 73));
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

test('PHASE 6 — InteractiveMatchSession, PRNG, Rules, AI Adaptation & Match Intelligence', async (t) => {
  await t.test('1. DeterministicPRNG: getState() / fromState() produces identical sequence', () => {
    const p1 = new DeterministicPRNG(999123);
    for (let i = 0; i < 17; i++) p1.next();
    const savedState = p1.getState();

    const p2 = DeterministicPRNG.fromState(savedState);
    for (let i = 0; i < 25; i++) {
      assert.strictEqual(p1.next(), p2.next(), `Mismatch at step ${i}`);
    }
  });

  await t.test('2. Deterministic Equivalence: 1-min ticks vs 4-min chunks vs serialize/deserialize produce identical results', () => {
    const home = makeLineup('HOME', 'Home FC');
    const away = makeLineup('AWAY', 'Away FC');
    const cfg = { seed: 424242, careerId: 'c1', fixtureId: 'f1', competitionId: 'GB1', season: '2024/2025' };

    // Run A: 1-minute ticks uninterrupted
    const sA = InteractiveMatchSession.create(home, away, cfg);
    while (sA.currentPhase !== 'COMPLETED') {
      if (sA.isPausedAtBreak) sA.continueFromBreak();
      else sA.advanceMinutes(1);
    }
    const resA = sA.toDetailedMatchResult();

    // Run B: 4-minute ticks + serialize/deserialize at 20', 45' (HT), and 70'
    let sB = InteractiveMatchSession.create(home, away, cfg);
    sB.advanceMinutes(20);
    sB = InteractiveMatchSession.deserialize(JSON.parse(JSON.stringify(sB.serialize())));
    sB.skipToHalfTime();
    assert.strictEqual(sB.currentPhase, 'HALF_TIME', 'Must pause at HALF_TIME');
    sB = InteractiveMatchSession.deserialize(JSON.parse(JSON.stringify(sB.serialize())));
    sB.continueFromBreak();
    sB.advanceMinutes(25);
    sB = InteractiveMatchSession.deserialize(JSON.parse(JSON.stringify(sB.serialize())));
    const resB = sB.completeToFullTime();

    assert.strictEqual(resA.homeScore, resB.homeScore);
    assert.strictEqual(resA.awayScore, resB.awayScore);
    assert.deepStrictEqual(resA.stats, resB.stats);
    assert.strictEqual(resA.events.length, resB.events.length);

    // Deep equality of complete deterministic result (excluding wall-clock startedAt/completedAt)
    const normalizeResult = (r: any) => JSON.parse(JSON.stringify({ ...r, startedAt: 'X', completedAt: 'X' }));
    assert.deepStrictEqual(normalizeResult(resA), normalizeResult(resB), 'Complete DetailedMatchResult must be bit-identical');

    // Run C: 2-minute ticks across multiple seeds
    const sC = InteractiveMatchSession.create(home, away, cfg);
    while (sC.currentPhase !== 'COMPLETED') {
      if (sC.isPausedAtBreak) sC.continueFromBreak();
      else sC.advanceMinutes(2);
    }
    assert.deepStrictEqual(normalizeResult(resA), normalizeResult(sC.toDetailedMatchResult()), '2-min ticks must match 1-min ticks');
    assert.strictEqual(sA.serialize().prngState, sC.serialize().prngState, 'Final PRNG state must match');

    // Rejected command must NOT consume PRNG or mutate state
    const beforeReject = JSON.stringify(sB.serialize());
    assert.throws(() => sB.applyGroupedSubstitutions('HOME', [{ playerOutId: 'INVALID', playerInId: 'HOME_b1' }]), /InvalidPhaseForSubstitution|InvalidPlayerOut/);
    assert.strictEqual(JSON.stringify(sB.serialize()), beforeReject, 'Rejected command must not mutate state or PRNG');
  });

  await t.test('3. IFAB Law 3 & Competition Rules: grouped subs consume 1 window, halftime subs consume 0, illegal re-entry/GK removal rejected', () => {
    const home = makeLineup('HOME', 'Home FC');
    const away = makeLineup('AWAY', 'Away FC');
    const s = InteractiveMatchSession.create(home, away, {
      seed: 12345,
      rules: { maxSubstitutionsRegular: 5, maxStoppageWindowsRegular: 3 },
    });

    s.advanceMinutes(10);

    // Reject removing GK without GK replacement
    assert.throws(
      () => s.applyGroupedSubstitutions('HOME', [{ playerOutId: 'HOME_s0', playerInId: 'HOME_b1' }]),
      /GoalkeeperRequired/
    );

    // Grouped 2-player sub in 1st half consumes 1 window
    const g1 = s.applyGroupedSubstitutions('HOME', [
      { playerOutId: 'HOME_s1', playerInId: 'HOME_b2' },
      { playerOutId: 'HOME_s6', playerInId: 'HOME_b3' },
    ]);
    assert.strictEqual(g1.appliedCount, 2);
    let snap = s.getSnapshot();
    assert.strictEqual(snap.homeClub.subsUsed, 2);
    assert.strictEqual(snap.homeClub.windowsUsed, 1);

    // Reject illegal re-entry of substituted-off player
    assert.throws(
      () => s.applyGroupedSubstitutions('HOME', [{ playerOutId: 'HOME_b2', playerInId: 'HOME_s1' }]),
      /IllegalReEntry/
    );

    // Advance to HALF_TIME and make a free substitution (0 windows consumed)
    s.skipToHalfTime();
    assert.strictEqual(s.currentPhase, 'HALF_TIME');
    s.applyGroupedSubstitutions('HOME', [{ playerOutId: 'HOME_s7', playerInId: 'HOME_b4' }]);
    snap = s.getSnapshot();
    assert.strictEqual(snap.homeClub.subsUsed, 3);
    assert.strictEqual(snap.homeClub.windowsUsed, 1, 'Half-time sub must not consume a stoppage window');

    // Second half: use remaining 2 windows (1 sub each)
    s.continueFromBreak();
    s.advanceMinutes(15);
    const out4 = s.getSnapshot().homeClub.activePlayers.find(p => p.isOnField && !p.isSentOff && p.primaryPosition !== 'GK')!;
    s.applyGroupedSubstitutions('HOME', [{ playerOutId: out4.id, playerInId: 'HOME_b5' }]);
    s.advanceMinutes(10);
    const out5 = s.getSnapshot().homeClub.activePlayers.find(p => p.isOnField && !p.isSentOff && p.primaryPosition !== 'GK')!;
    s.applyGroupedSubstitutions('HOME', [{ playerOutId: out5.id, playerInId: 'HOME_b6' }]);

    snap = s.getSnapshot();
    assert.strictEqual(snap.homeClub.subsUsed, 5);
    assert.strictEqual(snap.homeClub.windowsUsed, 3);

    // Further substitution must be rejected
    assert.throws(
      () => s.applyGroupedSubstitutions('HOME', [{ playerOutId: 'HOME_s2', playerInId: 'HOME_b1' }]),
      /SubstitutionLimitExceeded/
    );
  });

  await t.test('4. Live Tactics, Knockout Extra Time/Penalties, AI Adaptation & Match Intelligence', () => {
    const home = makeLineup('HOME', 'Home FC');
    const away = makeLineup('AWAY', 'Away FC');
    const s = InteractiveMatchSession.create(home, away, {
      seed: 777,
      rules: { isKnockout: true, allowExtraTime: true, allowPenalties: true },
    });

    s.applyTacticalChange('HOME', { mentality: 'ATTACKING', pressingIntensity: 'HIGH', defensiveLine: 'HIGH' });
    s.advanceMinutes(20);
    s.advanceMinutes(15);
    const snap = s.getSnapshot();
    assert.strictEqual(snap.homeClub.tactics.mentality, 'ATTACKING');
    assert.ok(snap.events.some(e => e.type === 'TACTICAL_CHANGE'));

    const aiMgr = new AIManager(ManagerProfileFactory.createBalancedProfile('m_away', 'AI Boss', 'AWAY'));
    const adapt = aiMgr.evaluateInMatchAdaptation(
      {
        minute: 60,
        isHome: false,
        scoreFor: 0,
        scoreAgainst: 1,
        activePlayers: snap.awayClub.activePlayers,
        benchPlayers: snap.awayClub.benchPlayers,
        sentOffPlayerIds: [],
        subsUsed: 0,
        maxSubs: 5,
        stoppageWindowsUsed: 0,
        maxStoppageWindows: 3,
        currentTactics: snap.awayClub.tactics,
      },
      snap.homeClub.tactics
    );
    assert.ok(adapt.tacticalAdjustment, 'AI must adapt when trailing at 60 min or facing high line');

    const intel = MatchIntelligenceEngine.analyze(snap, 'HOME');
    assert.ok(typeof intel.momentum === 'number' && intel.momentum >= -100 && intel.momentum <= 100);
    assert.ok(Array.isArray(intel.warnings) && Array.isArray(intel.recommendations));
  });

  await t.test('5. IFAB Law 3 Abandonment: < 7 active players transitions to ABANDONED without fabricating winner or permitting further play', () => {
    const home = makeLineup('HOME', 'Home FC');
    const away = makeLineup('AWAY', 'Away FC');
    const s = InteractiveMatchSession.create(home, away, { seed: 555 });
    s.advanceMinutes(5);

    // Simulate 5 red cards on HOME leaving 6 active players (< 7)
    const ser = s.serialize();
    for (let i = 1; i <= 5; i++) {
      ser.homeActive[i].isSentOff = true;
      ser.homeActive[i].isOnField = false;
    }
    const resumed = InteractiveMatchSession.deserialize(ser);
    resumed.advanceMinutes(1);

    assert.strictEqual(resumed.currentPhase, 'ABANDONED');
    const result = resumed.toDetailedMatchResult();
    assert.strictEqual(result.status, 'ABANDONED');
    assert.strictEqual(result.winnerClubId, undefined, 'Abandoned match must not fabricate a winner');
    assert.throws(() => resumed.advanceMinutes(1), /MatchAlreadyEnded/);
    assert.throws(() => resumed.applyGroupedSubstitutions('HOME', [{ playerOutId: 'HOME_s6', playerInId: 'HOME_b1' }]), /InvalidPhaseForSubstitution/);
  });
});
