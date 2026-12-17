import test from 'node:test';
import assert from 'node:assert/strict';
import { InteractionEngine } from '../dist/index.js';
import type { SimPlayer, ManagerPlayerRelationship } from '../dist/index.js';

function makePlayer(id: string): SimPlayer {
  return {
    id,
    name: `Player ${id}`,
    primaryPosition: 'CM',
    overallRating: 76,
    potentialRating: 82,
    condition: 100,
    morale: 70,
    clubId: 'club_1',
    playingTimeStats: {
      season: '2024/2025',
      starts: 3,
      subAppearances: 1,
      minutesPlayed: 280,
      eligibleFixtures: 4,
      consecutiveOmissions: 0,
      unavailableFixtures: 0,
      recordedFixtureIds: ['f1', 'f2', 'f3', 'f4'],
    },
    attributes: {
      ballControl: 70, crossing: 70, curve: 70, dribbling: 70, finishing: 70,
      freeKickAccuracy: 70, headingAccuracy: 70, longPassing: 70, longShots: 70,
      marking: 70, penalties: 70, shortPassing: 70, shotPower: 70,
      slidingTackle: 70, standingTackle: 70, volleys: 70,
      aggression: 65, anticipation: 70, composure: 70, concentration: 70,
      decisions: 70, determination: 75, flair: 70, leadership: 74,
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

test('S10.5 Manager-Player Relationships & Interactions Suite', async (t) => {
  await t.test('1. Context gates available interactions and prevents invalid actions', () => {
    const p = makePlayer('p_1');
    const rels: Record<string, ManagerPlayerRelationship> = {};
    const rel = InteractionEngine.ensureRelationship(rels, p.id);

    const opts = InteractionEngine.getAvailableInteractions({
      player: p, relationship: rel, promises: [], currentDate: '2024-09-15', tenureDays: 365,
    });
    assert.ok(opts.some((o) => o.type === 'PRAISE_PERFORMANCE'));
    assert.ok(!opts.some((o) => o.type === 'ENCOURAGE_INJURED'));
    assert.ok(!opts.some((o) => o.type === 'WELCOME_SIGNING'));

    const invalid = InteractionEngine.executeInteraction({
      player: p, relationship: rel, promises: [], type: 'ENCOURAGE_INJURED',
      managerReputation: 65, currentDate: '2024-09-15', tenureDays: 365,
    });
    assert.equal(invalid.success, false);
  });

  await t.test('2. Cooldowns use simulation dates and block repeated praise farming', () => {
    const p = makePlayer('p_2');
    const rels: Record<string, ManagerPlayerRelationship> = {};
    const rel = InteractionEngine.ensureRelationship(rels, p.id);

    const first = InteractionEngine.executeInteraction({
      player: p, relationship: rel, promises: [], type: 'PRAISE_PERFORMANCE',
      managerReputation: 70, currentDate: '2024-09-15', tenureDays: 365,
    });
    assert.equal(first.success, true);
    const moraleAfterFirst = p.morale!;

    // Immediate repeat on same or next day must be blocked by cooldown
    const repeat = InteractionEngine.executeInteraction({
      player: p, relationship: rel, promises: [], type: 'PRAISE_PERFORMANCE',
      managerReputation: 70, currentDate: '2024-09-16', tenureDays: 365,
    });
    assert.equal(repeat.success, false);
    assert.equal(p.morale, moraleAfterFirst);

    // After 14-day cooldown expires, interaction succeeds again
    const afterCooldown = InteractionEngine.executeInteraction({
      player: p, relationship: rel, promises: [], type: 'PRAISE_PERFORMANCE',
      managerReputation: 70, currentDate: '2024-09-30', tenureDays: 365,
    });
    assert.equal(afterCooldown.success, true);
  });
});
