import test from 'node:test';
import assert from 'node:assert';

process.env.NODE_ENV = 'test';
import {
  FogOfWarEngine,
  ScoutingEngine,
  TransferMarket,
  RegistrationEngine,
} from '../dist/index.js';
import type { SimClub, SimPlayer, Position } from '../src/types/index.js';
import type { AgeVerificationOverrideRecord } from '../src/transfer/transfer-types.js';

function createDummyPlayer(id: string, name: string, clubId?: string): SimPlayer {
  return {
    id,
    clubId,
    name,
    primaryPosition: 'ST' as Position,
    overallRating: 82,
    potentialRating: 88,
    condition: 100,
    wageWeeklyEur: 50000,
    marketValueEur: 40000000,
    nationality: 'England',
    dateOfBirth: '2001-05-15',
    attributes: {
      finishing: 85,
      pace: 88,
      dribbling: 80,
      passing: 72,
      stamina: 80,
      strength: 78,
      composure: 81,
      consistency: 75,
      injuryProneness: 20,
    } as any,
  };
}

function createDummyClubs(): SimClub[] {
  return [
    {
      id: 'arsenal',
      name: 'Arsenal FC',
      shortName: 'Arsenal',
      competitionId: 'GB1',
      reputation: 88,
    },
    {
      id: 'chelsea',
      name: 'Chelsea FC',
      shortName: 'Chelsea',
      competitionId: 'GB1',
      reputation: 84,
    },
    {
      id: 'norwich',
      name: 'Norwich City',
      shortName: 'Norwich',
      competitionId: 'GB2',
      reputation: 62,
    },
  ];
}

test('Fog of War: Server-authoritative masking prevents raw attribute leaks', () => {
  const player = createDummyPlayer('p1', 'Bukayo Saka', 'arsenal');

  // Case 1: Unscouted external player (knowledge 0%)
  const masked0 = FogOfWarEngine.maskPlayerProfile(player, undefined, false, 'Arsenal FC', 40000000);

  // CRITICAL SECURITY INVARIANTS:
  assert.strictEqual(masked0.exactAttributes, undefined, 'exactAttributes must be undefined for unscouted player');
  assert.strictEqual(masked0.overallRating, null, 'overallRating must be null for unscouted player');
  assert.strictEqual(masked0.potentialRating, null, 'potentialRating must be null for unscouted player');
  assert.strictEqual(masked0.isFullyScouted, false);
  assert.strictEqual(masked0.isOwnPlayer, false);

  // Uncertainty ranges must be present and encompass real values
  assert.ok(masked0.overallRatingRange.min <= player.overallRating);
  assert.ok(masked0.overallRatingRange.max >= player.overallRating);
  assert.ok(masked0.attributeRanges?.finishing);
  assert.ok(masked0.attributeRanges.finishing.min <= 85);
  assert.ok(masked0.attributeRanges.finishing.max >= 85);

  // Hidden personality traits must NOT be present
  assert.strictEqual(masked0.coachReport?.personalityTraits, undefined);

  // Verify that JSON serialization physically omits exactAttributes
  const jsonStr = JSON.stringify(masked0);
  const parsed = JSON.parse(jsonStr);
  assert.strictEqual(parsed.exactAttributes, undefined);
  assert.strictEqual(parsed.overallRating, null);
  assert.strictEqual(parsed.potentialRating, null);
  assert.ok(!jsonStr.includes('"exactAttributes"'));

  // Case 2: Partially scouted player (knowledge 60%)
  const knowledge60 = {
    playerId: 'p1',
    clubId: 'chelsea',
    knowledgeLevel: 60,
    lastScoutedDate: '2024-08-01',
    pros: ['Pacey attacker'],
    cons: ['Needs defensive work'],
    recommendation: 'SIGN' as const,
  };
  const masked60 = FogOfWarEngine.maskPlayerProfile(player, knowledge60, false, 'Arsenal FC', 40000000);
  assert.strictEqual(masked60.exactAttributes, undefined, 'exactAttributes still undefined at 60% knowledge');
  assert.strictEqual(masked60.overallRating, null);
  assert.ok(masked60.coachReport?.recommendation === 'SIGN');
  // Range should be narrower than at 0%
  const width0 = masked0.overallRatingRange.max - masked0.overallRatingRange.min;
  const width60 = masked60.overallRatingRange.max - masked60.overallRatingRange.min;
  assert.ok(width60 <= width0, `Knowledge 60% range width (${width60}) must be narrower or equal to 0% (${width0})`);

  // Case 3: Fully scouted external player (knowledge 100%)
  const knowledge100 = { ...knowledge60, knowledgeLevel: 100 };
  const masked100 = FogOfWarEngine.maskPlayerProfile(player, knowledge100, false, 'Arsenal FC', 40000000);
  assert.strictEqual(masked100.isFullyScouted, true);
  assert.strictEqual(masked100.overallRating, 82);
  assert.strictEqual(masked100.potentialRating, 88);
  assert.ok(masked100.exactAttributes);
  assert.strictEqual(masked100.exactAttributes.finishing, 85);

  // Case 4: Own club player (always 100% visible regardless of external knowledge)
  const ownPlayer = FogOfWarEngine.maskPlayerProfile(player, undefined, true, 'Arsenal FC', 40000000);
  assert.strictEqual(ownPlayer.isFullyScouted, true);
  assert.strictEqual(ownPlayer.isOwnPlayer, true);
  assert.strictEqual(ownPlayer.overallRating, 82);
  assert.ok(ownPlayer.exactAttributes);
  assert.strictEqual(ownPlayer.exactAttributes.pace, 88);
});

test('ScoutingEngine: Generates realistic scouts and handles assignments', () => {
  const clubs = createDummyClubs();
  const engine = new ScoutingEngine(clubs, undefined, 42);

  const arsenalScouts = engine.getScoutsForClub('arsenal');
  const norwichScouts = engine.getScoutsForClub('norwich');

  assert.ok(arsenalScouts.length >= 3, 'Top club should have at least 3 scouts');
  assert.ok(norwichScouts.length >= 2, 'Lower club should have at least 2 scouts');

  // Top club scouts have higher average attributes
  const avgArsenal = arsenalScouts.reduce((acc, s) => acc + s.judgingAbility, 0) / arsenalScouts.length;
  const avgNorwich = norwichScouts.reduce((acc, s) => acc + s.judgingAbility, 0) / norwichScouts.length;
  assert.ok(avgArsenal > avgNorwich, `Arsenal scout quality (${avgArsenal}) should exceed Norwich (${avgNorwich})`);

  // Assign scout to player
  const scout = arsenalScouts[0];
  const assignment = engine.assignScoutToPlayer(scout.id, 'p_target_1', '2024-07-01', 14);
  assert.strictEqual(assignment.status, 'ACTIVE');
  assert.strictEqual(assignment.scoutId, scout.id);
  assert.strictEqual(assignment.targetPlayerId, 'p_target_1');

  const updatedScout = engine.getScout(scout.id);
  assert.strictEqual(updatedScout?.activeAssignmentId, assignment.id);

  // Cancel assignment
  const cancelled = engine.cancelAssignment(assignment.id);
  assert.strictEqual(cancelled, true);
  assert.strictEqual(engine.getScout(scout.id)?.activeAssignmentId, null);
});

test('ScoutingEngine: Calendar progression increases knowledge and completes assignments', () => {
  const clubs = createDummyClubs();
  const engine = new ScoutingEngine(clubs, undefined, 123);
  const player = createDummyPlayer('p_target_2', 'Target Striker');

  const scout = engine.getScoutsForClub('arsenal')[0];
  const asgn = engine.assignScoutToPlayer(scout.id, player.id, '2024-07-01', 7);

  // Simulate 7 days
  let completedCount = 0;
  for (let day = 1; day <= 7; day++) {
    const report = engine.processDay(`2024-07-0${day}`, [player]);
    completedCount += report.completedAssignments.length;
  }

  assert.strictEqual(completedCount, 1, 'Assignment should be marked completed after 7 days');
  const finalKnowledge = engine.getKnowledge('arsenal', player.id);
  assert.ok(finalKnowledge, 'Knowledge record should exist');
  assert.strictEqual(finalKnowledge?.knowledgeLevel, 100, 'Knowledge level should reach 100% on completion');
  assert.ok(finalKnowledge?.pros.length > 0, 'Completed scout report should include pros');
});

test('ScoutingEngine: Career-isolated shortlists', () => {
  const clubs = createDummyClubs();
  const engine = new ScoutingEngine(clubs, undefined, 42);

  engine.addToShortlist('arsenal', 'p10', 'HIGH', 'Top target for summer');
  engine.addToShortlist('chelsea', 'p20', 'MEDIUM', 'Alternative target');

  // Verify Arsenal shortlist
  const arsenalList = engine.getShortlist('arsenal');
  assert.strictEqual(arsenalList.length, 1);
  assert.strictEqual(arsenalList[0].playerId, 'p10');
  assert.strictEqual(arsenalList[0].priority, 'HIGH');
  assert.strictEqual(arsenalList[0].notes, 'Top target for summer');

  // Verify Chelsea shortlist isolation
  const chelseaList = engine.getShortlist('chelsea');
  assert.strictEqual(chelseaList.length, 1);
  assert.strictEqual(chelseaList[0].playerId, 'p20');

  // Isolation check: Arsenal cannot see Chelsea shortlist
  assert.strictEqual(engine.isPlayerOnShortlist('arsenal', 'p20'), false);
  assert.strictEqual(engine.isPlayerOnShortlist('chelsea', 'p10'), false);

  // Shortlist update behavior (updating notes/priority without duplicate)
  engine.addToShortlist('arsenal', 'p10', 'LOW', 'Demoted target');
  const updatedArsenalList = engine.getShortlist('arsenal');
  assert.strictEqual(updatedArsenalList.length, 1, 'Shortlist should not duplicate entries');
  assert.strictEqual(updatedArsenalList[0].priority, 'LOW');
  assert.strictEqual(updatedArsenalList[0].notes, 'Demoted target');

  // Removal
  const removed = engine.removeFromShortlist('arsenal', 'p10');
  assert.strictEqual(removed, true);
  assert.strictEqual(engine.getShortlist('arsenal').length, 0);
});

test('ScoutingEngine & TransferMarket: Serialization and state persistence', () => {
  const clubs = createDummyClubs();
  const players = [createDummyPlayer('p1', 'Player One', 'arsenal')];
  const market = new TransferMarket(clubs, players, undefined, undefined, 42);

  // Assign scout and add to shortlist
  const scout = market.scouting.getScoutsForClub('arsenal')[0];
  market.scouting.assignScoutToPlayer(scout.id, 'p1', '2024-07-01', 10);
  market.scouting.addToShortlist('arsenal', 'p1', 'HIGH', 'Must sign');

  // Serialize market
  const serialized = market.serialize();
  assert.ok(serialized.scouting, 'SerializedTransferMarketState must include scouting state');
  assert.ok(serialized.scouting.scouts.length > 0);
  assert.strictEqual(serialized.scouting.assignments.length, 1);
  assert.strictEqual(serialized.scouting.shortlists.length, 1);

  // Reload new market from serialized state
  const reloadedMarket = new TransferMarket(clubs, players, undefined, undefined, 42, serialized);
  const reloadedShortlist = reloadedMarket.scouting.getShortlist('arsenal');
  assert.strictEqual(reloadedShortlist.length, 1);
  assert.strictEqual(reloadedShortlist[0].playerId, 'p1');
  assert.strictEqual(reloadedShortlist[0].priority, 'HIGH');
  assert.strictEqual(reloadedShortlist[0].notes, 'Must sign');

  const reloadedAssignments = reloadedMarket.scouting.getAssignmentsForClub('arsenal');
  assert.strictEqual(reloadedAssignments.length, 1);
  assert.strictEqual(reloadedAssignments[0].targetPlayerId, 'p1');
});

test('RegistrationEngine: AgeVerificationOverrideRecord persistence and registration', () => {
  const regEngine = new RegistrationEngine();
  const unverifiedPlayer: SimPlayer = {
    id: 'p_unverified_1',
    clubId: 'arsenal',
    name: 'Unverified Player',
    primaryPosition: 'ST' as Position,
    overallRating: 75,
    potentialRating: 80,
    condition: 100,
    dateOfBirth: 'UNKNOWN',
  };

  const gk: SimPlayer = {
    id: 'p_gk_1',
    clubId: 'arsenal',
    name: 'David Raya',
    primaryPosition: 'GK' as Position,
    overallRating: 84,
    potentialRating: 86,
    condition: 100,
    dateOfBirth: '1995-09-15',
  };

  // Initially, registration should fail because DOB is UNKNOWN and no override exists
  const initialReg = regEngine.registerSquad('GB1', '2024/2025', 'arsenal', ['p_unverified_1', 'p_gk_1'], [unverifiedPlayer, gk]);
  assert.strictEqual(initialReg.success, false);
  assert.ok(initialReg.errors?.some(e => e.includes('AGE_VERIFICATION_REQUIRED')));

  // Add official AgeVerificationOverrideRecord
  const overrideRecord: AgeVerificationOverrideRecord = {
    playerId: 'p_unverified_1',
    competitionId: 'GB1',
    season: '2024/2025',
    clubId: 'arsenal',
    authorizedBy: 'The Football Association Regulatory Board',
    authorizedDate: '2024-08-15',
    reason: 'Official passport verification accepted following nationality tribunal',
    documentReference: 'FA-REG-2024-88192',
    verifiedAge: 24,
  };

  regEngine.addAgeVerificationOverride(overrideRecord);

  // Registration should now succeed
  const overrideReg = regEngine.registerSquad('GB1', '2024/2025', 'arsenal', ['p_unverified_1', 'p_gk_1'], [unverifiedPlayer, gk]);
  assert.strictEqual(overrideReg.success, true);
  assert.ok(overrideReg.registration?.registeredPlayerIds.includes('p_unverified_1'));

  // Test serialization & persistence across save/reload
  const serialized = regEngine.serialize();
  const reloadedRegEngine = new RegistrationEngine(serialized);
  assert.strictEqual(reloadedRegEngine.hasAgeVerificationOverride('GB1', '2024/2025', 'p_unverified_1'), true);

  const reloadedEligibility = reloadedRegEngine.isPlayerEligible('GB1', '2024/2025', 'arsenal', unverifiedPlayer);
  assert.strictEqual(reloadedEligibility.eligible, true);
  assert.strictEqual(reloadedEligibility.status, 'REGISTERED_SENIOR');
});
