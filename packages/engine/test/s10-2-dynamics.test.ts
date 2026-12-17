import test from 'node:test';
import assert from 'node:assert/strict';
import { DynamicsEngine, FootballWorld } from '../dist/index.js';
import type { SimPlayer, SimClub, SimCompetition } from '../dist/index.js';

function makeSquad(): SimPlayer[] {
  return Array.from({ length: 14 }, (_, idx) => ({
    id: `p_${idx + 1}`,
    name: `Player ${idx + 1}`,
    primaryPosition: idx === 0 ? 'GK' : 'CM',
    overallRating: 65 + (idx % 15),
    potentialRating: 80,
    condition: 100,
    clubId: 'club_1',
    age: idx < 4 ? 30 : idx < 10 ? 25 : 19,
    attributes: {
      ballControl: 70, crossing: 70, curve: 70, dribbling: 70, finishing: 70,
      freeKickAccuracy: 70, headingAccuracy: 70, longPassing: 70, longShots: 70,
      marking: 70, penalties: 70, shortPassing: 70, shotPower: 70,
      slidingTackle: 70, standingTackle: 70, volleys: 70,
      aggression: 65, anticipation: 70, composure: 70, concentration: 70,
      decisions: 70, determination: idx === 1 ? 85 : 65, flair: 70,
      leadership: idx === 1 ? 88 : idx === 2 ? 80 : 48,
      offTheBall: 70, positioning: 70, teamwork: 74, vision: 70,
      workRateAttacking: 70, workRateDefending: 70,
      acceleration: 70, agility: 70, balance: 70, jumpingReach: 70,
      naturalFitness: 70, pace: 70, stamina: 70, strength: 70,
      gkDiving: 10, gkHandling: 10, gkKicking: 10, gkPositioning: 10,
      gkReflexes: 10, gkOneOnOnes: 10,
      injuryProneness: 20, consistency: 70, bigMatchTemperament: 70,
      controversy: 20, ambition: 70, loyalty: 70,
    },
  }));
}

test('S10.2 Dressing-Room Hierarchy & Social Dynamics Suite', async (t) => {
  await t.test('1. Hierarchy and sparse social groups initialize deterministically without equating OVR with leadership', () => {
    const squad = makeSquad();
    // Give p_2 lower OVR but highest leadership + captaincy
    squad[1].overallRating = 66;
    squad[5].overallRating = 88;
    squad[5].attributes.leadership = 35;

    const dyn = DynamicsEngine.initializeClubDynamics('club_1', squad, '2024-09-01', 'p_2');
    assert.equal(dyn.hierarchy['p_2'], 'TEAM_LEADER');
    assert.notEqual(dyn.hierarchy['p_6'], 'TEAM_LEADER');
    assert.ok(dyn.socialGroups.length >= 2);
  });

  await t.test('2. New arrivals integrate over time through daily ticks', () => {
    const squad = makeSquad();
    const dyn = DynamicsEngine.initializeClubDynamics('club_1', squad, '2024-09-01');
    const newSigning = { ...squad[0], id: 'p_new', name: 'New Signing', age: 24 };
    squad.push(newSigning);

    DynamicsEngine.applyDynamicsEvent(dyn, squad, 'NEW_SIGNING', '2024-09-02', {
      eventKey: 'sign_p_new',
      summary: 'New Signing joined the squad.',
      affectedPlayerId: 'p_new',
    });
    assert.equal(dyn.hierarchy['p_new'], 'NEW_ARRIVAL');

    // Advance 95 days
    for (let i = 3; i <= 98; i++) {
      const d = new Date(Date.UTC(2024, 8, i)).toISOString().slice(0, 10);
      DynamicsEngine.processDailyTick(dyn, squad, d);
    }
    assert.notEqual(dyn.hierarchy['p_new'], 'NEW_ARRIVAL');
  });

  await t.test('3. Event deduplication prevents repeated identical event amplification', () => {
    const squad = makeSquad();
    const dyn = DynamicsEngine.initializeClubDynamics('club_1', squad, '2024-09-01');
    const initialAtm = dyn.atmosphere;

    const ev1 = DynamicsEngine.applyDynamicsEvent(dyn, squad, 'LEADER_SOLD', '2024-09-05', {
      eventKey: 'sold_p_2',
      summary: 'Team leader departed.',
    });
    const ev2 = DynamicsEngine.applyDynamicsEvent(dyn, squad, 'LEADER_SOLD', '2024-09-05', {
      eventKey: 'sold_p_2',
      summary: 'Team leader departed.',
    });

    assert.ok(ev1 !== null);
    assert.equal(ev2, null);
    assert.equal(dyn.atmosphere, initialAtm - 8);
  });

  await t.test('4. Dynamics state persists across FootballWorld save/reload', async () => {
    const comp: SimCompetition = {
      id: 'comp_1', name: 'League 1', code: 'L1', country: 'England',
      tier: 1, reputation: 80, format: 'LEAGUE', teamsCount: 2,
      relegationSlots: 0, promotionSlots: 0, continentalSlots: 0, active: true,
    };
    const club: SimClub = { id: 'club_1', name: 'Test FC', shortName: 'TFC', competitionId: 'comp_1', reputation: 70 };
    const squad = makeSquad();
    const world = new FootballWorld([comp], [club], squad, [], { seed: 1337, humanClubs: ['club_1'] });
    world.getOrHydrateCareerState({
      managerName: 'Coach Test',
      managerNationality: 'ENG',
      tacticalPhilosophy: 'BALANCED',
      clubId: 'club_1',
    });

    const dyn = world.getOrInitializeClubDynamics('club_1');
    DynamicsEngine.applyDynamicsEvent(dyn, squad, 'WIN_STREAK', '2024-09-02', {
      eventKey: 'win_streak_1',
      summary: 'Three consecutive wins lifted spirits.',
    });

    const saved = world.serializeWorld();
    const restored = new FootballWorld([], [], [], [], { seed: 1 });
    await restored.loadWorld({ save: async () => {}, load: async () => saved });
    const restoredDyn = restored.getOrInitializeClubDynamics('club_1');
    assert.equal(restoredDyn.atmosphere, dyn.atmosphere);
    assert.equal(restoredDyn.recentEvents.length, 1);
  });
});
