import test from 'node:test';
import assert from 'node:assert/strict';
import { MoraleEngine, PostMatchConsequenceEngine, PersonalityEngine } from '../dist/index.js';
import type { SimPlayer, Fixture } from '../dist/index.js';

function makePlayer(id: string, morale = 70): SimPlayer {
  return {
    id,
    name: `Player ${id}`,
    primaryPosition: 'CM',
    overallRating: 75,
    potentialRating: 80,
    condition: 100,
    morale,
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
  };
}

test('S10.3 Advanced Morale & Player Happiness Suite', async (t) => {
  await t.test('1. Post-match consequences occur exactly once via event deduplication', () => {
    const p1 = makePlayer('p_1', 70);
    const p2 = makePlayer('p_2', 70);
    const fixture: Fixture = {
      id: 'fix_1', competitionId: 'comp_1', season: '2024/2025', round: 1,
      homeClubId: 'club_1', awayClubId: 'club_2', scheduledDate: '2024-09-14',
      status: 'COMPLETED', homeScore: 2, awayScore: 0, isVerified: true,
    };

    const res1 = PostMatchConsequenceEngine.applyMatchMorale({
      fixture, homeScore: 2, awayScore: 0,
      homeSquad: [p1], awaySquad: [p2],
      performances: [{
        playerId: 'p_1', clubId: 'club_1', minutesPlayed: 90, rating: 8.2,
        goals: 1, assists: 0, yellowCards: 0, redCards: 0,
      }],
    });
    const afterFirst = p1.morale!;
    assert.ok(afterFirst > 70);
    assert.equal(res1.updatedCount, 2);

    // Second call with same fixture id must be a no-op on morale
    PostMatchConsequenceEngine.applyMatchMorale({
      fixture, homeScore: 2, awayScore: 0,
      homeSquad: [p1], awaySquad: [p2],
      performances: [{
        playerId: 'p_1', clubId: 'club_1', minutesPlayed: 90, rating: 8.2,
        goals: 1, assists: 0, yellowCards: 0, redCards: 0,
      }],
    });
    assert.equal(p1.morale, afterFirst);
  });

  await t.test('2. Natural recovery prevents permanent zero-morale traps and 100-morale inflation', () => {
    const pLow = makePlayer('p_low', 10);
    MoraleEngine.ensureHappinessState(pLow, '2024-09-01');
    for (let d = 2; d <= 30; d++) {
      const iso = new Date(Date.UTC(2024, 8, d)).toISOString().slice(0, 10);
      MoraleEngine.processDailyTick(pLow, iso, 70);
    }
    assert.ok(pLow.morale! > 25);

    const pHigh = makePlayer('p_high', 98);
    MoraleEngine.ensureHappinessState(pHigh, '2024-09-01');
    for (let d = 2; d <= 30; d++) {
      const iso = new Date(Date.UTC(2024, 8, d)).toISOString().slice(0, 10);
      MoraleEngine.processDailyTick(pHigh, iso, 65);
    }
    assert.ok(pHigh.morale! < 95);
  });

  await t.test('3. Different personalities respond differently to morale events and reasons expire', () => {
    const pCalm = makePlayer('p_calm', 70);
    pCalm.attributes.controversy = 5;
    pCalm.attributes.composure = 90;
    pCalm.personality = PersonalityEngine.initializePersonality(pCalm, 1337);

    const pFiery = makePlayer('p_fiery', 70);
    pFiery.attributes.controversy = 90;
    pFiery.attributes.composure = 20;
    pFiery.personality = PersonalityEngine.initializePersonality(pFiery, 1337);

    MoraleEngine.applyEvent({
      player: pCalm, eventKey: 'crit_1', category: 'MANAGER',
      label: 'Criticized by manager', baseShortTermDelta: -6,
      currentDate: '2024-09-01', decayDays: 7, personalityEvent: 'CRITICISM',
    });
    MoraleEngine.applyEvent({
      player: pFiery, eventKey: 'crit_1', category: 'MANAGER',
      label: 'Criticized by manager', baseShortTermDelta: -6,
      currentDate: '2024-09-01', decayDays: 7, personalityEvent: 'CRITICISM',
    });

    assert.ok(pFiery.morale! <= pCalm.morale!);
    assert.equal(pFiery.happiness!.reasons.length, 1);

    // Advance past decayDays (7)
    MoraleEngine.processDailyTick(pFiery, '2024-09-10', 68);
    assert.equal(pFiery.happiness!.reasons.length, 0);
  });
});
