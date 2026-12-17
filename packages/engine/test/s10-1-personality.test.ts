import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PersonalityEngine,
  FogOfWarEngine,
  PlayerProgressionEngine,
  FootballWorld,
} from '../dist/index.js';
import type { SimPlayer, SimClub, SimCompetition } from '../dist/index.js';

function makePlayer(id: string, overrides: Partial<SimPlayer> = {}): SimPlayer {
  return {
    id,
    name: `Player ${id}`,
    primaryPosition: 'CM',
    overallRating: 75,
    potentialRating: 82,
    condition: 100,
    clubId: 'club_1',
    age: 22,
    attributes: {
      ballControl: 75, crossing: 70, curve: 70, dribbling: 74, finishing: 68,
      freeKickAccuracy: 65, headingAccuracy: 66, longPassing: 76, longShots: 70,
      marking: 68, penalties: 70, shortPassing: 78, shotPower: 72,
      slidingTackle: 65, standingTackle: 68, volleys: 65,
      aggression: 65, anticipation: 74, composure: 75, concentration: 74,
      decisions: 76, determination: 80, flair: 70, leadership: 78,
      offTheBall: 74, positioning: 72, teamwork: 79, vision: 77,
      workRateAttacking: 74, workRateDefending: 72,
      acceleration: 74, agility: 74, balance: 75, jumpingReach: 68,
      naturalFitness: 78, pace: 74, stamina: 78, strength: 72,
      gkDiving: 10, gkHandling: 10, gkKicking: 10, gkPositioning: 10,
      gkReflexes: 10, gkOneOnOnes: 10,
      injuryProneness: 25, consistency: 78, bigMatchTemperament: 76,
      controversy: 15, ambition: 72, loyalty: 75,
    },
    ...overrides,
  };
}

test('S10.1 Personality Engine Suite', async (t) => {
  await t.test('1. Deterministic initialization: same seed and player produce identical personality', () => {
    const p1 = makePlayer('p_101');
    const p2 = makePlayer('p_101');
    const prof1 = PersonalityEngine.initializePersonality(p1, 1337);
    const prof2 = PersonalityEngine.initializePersonality(p2, 1337);

    assert.deepEqual(prof1, prof2);
    assert.equal(prof1.isSimulated, true);
    assert.equal(prof1.dataSource, 'SIMULATION_INITIALIZED');
    assert.equal(prof1.classification, PersonalityEngine.classifyPersonality(prof1.attributes));
  });

  await t.test('2. Legacy save normalization provides bounded defaults without overwriting valid profiles', () => {
    const legacyPlayer = makePlayer('p_legacy');
    assert.equal(legacyPlayer.personality, undefined);

    const normalized = PersonalityEngine.normalizePersonality(legacyPlayer, 4242);
    assert.ok(normalized);
    assert.ok(normalized.attributes.professionalism >= 1 && normalized.attributes.professionalism <= 100);
    assert.equal(normalized.classification, PersonalityEngine.classifyPersonality(normalized.attributes));

    // Mutate an attribute and verify normalize re-derives classification coherently
    legacyPlayer.personality!.attributes.temperament = 20;
    const reNormalized = PersonalityEngine.normalizePersonality(legacyPlayer, 4242);
    assert.equal(reNormalized.classification, 'TEMPERAMENTAL');
  });

  await t.test('3. Different personalities produce measurably different bounded training and decision responses', () => {
    const modelPro = makePlayer('p_pro');
    modelPro.attributes.determination = 92;
    modelPro.attributes.consistency = 92;
    modelPro.attributes.controversy = 5;
    const proProf = PersonalityEngine.initializePersonality(modelPro, 1337);

    const temperamental = makePlayer('p_temp');
    temperamental.attributes.determination = 35;
    temperamental.attributes.consistency = 35;
    temperamental.attributes.controversy = 85;
    temperamental.attributes.composure = 30;
    const tempProf = PersonalityEngine.initializePersonality(temperamental, 1337);

    const proTrain = PersonalityEngine.calculateTrainingInfluence(proProf);
    const tempTrain = PersonalityEngine.calculateTrainingInfluence(tempProf);
    assert.ok(proTrain > tempTrain);
    assert.ok(proTrain <= 1.15 && proTrain >= 0.85);
    assert.ok(tempTrain <= 1.15 && tempTrain >= 0.85);

    const proCrit = PersonalityEngine.calculateDecisionResponse(proProf, 'CRITICISM');
    const tempCrit = PersonalityEngine.calculateDecisionResponse(tempProf, 'CRITICISM');
    assert.ok(tempCrit > proCrit);
    assert.ok(tempCrit <= 1.3 && proCrit >= 0.75);
  });

  await t.test('4. Fog of War masks personality summary and never leaks raw numerical personality attributes', () => {
    const player = makePlayer('p_fow');
    player.personality = PersonalityEngine.initializePersonality(player, 1337);

    const lowKnowledge = FogOfWarEngine.maskPlayerProfile(player, undefined, false, 'Other FC');
    assert.ok(lowKnowledge.personalitySummary);
    assert.equal(lowKnowledge.personalitySummary!.classificationLabel, 'Unassessed');
    assert.equal(lowKnowledge.personalitySummary!.knownTraits.length, 0);
    assert.ok(lowKnowledge.personalitySummary!.unknownTraitsCount > 0);
    assert.equal((lowKnowledge as any).personality, undefined);

    const highKnowledge = FogOfWarEngine.maskPlayerProfile(
      player,
      { playerId: player.id, clubId: 'club_1', knowledgeLevel: 85, lastScoutedDate: '2024-09-01', pros: [], cons: [] },
      false,
      'Other FC'
    );
    assert.ok(highKnowledge.personalitySummary!.knownTraits.length > 0);
    assert.equal(highKnowledge.personalitySummary!.unknownTraitsCount, 0);
  });

  await t.test('5. ProgressionEngine integrates bounded personality training influence', () => {
    const pHigh = makePlayer('p_high', { overallRating: 70, potentialRating: 88, age: 20 });
    pHigh.personality = {
      attributes: {
        ambition: 85, professionalism: 95, determination: 90, loyalty: 70,
        adaptability: 70, leadership: 70, temperament: 80, pressureHandling: 80,
        teamwork: 80, competitiveness: 80, consistency: 85, mediaHandling: 80,
      },
      classification: 'MODEL_PROFESSIONAL',
      isSimulated: true,
      dataSource: 'SIMULATION_INITIALIZED',
    };

    const pLow = makePlayer('p_low', { overallRating: 70, potentialRating: 88, age: 20 });
    pLow.personality = {
      attributes: {
        ambition: 30, professionalism: 25, determination: 30, loyalty: 50,
        adaptability: 50, leadership: 40, temperament: 30, pressureHandling: 40,
        teamwork: 40, competitiveness: 40, consistency: 35, mediaHandling: 40,
      },
      classification: 'TEMPERAMENTAL',
      isSimulated: true,
      dataSource: 'SIMULATION_INITIALIZED',
    };

    const resHigh = PlayerProgressionEngine.applyMatchProgression(pHigh, {
      playerId: pHigh.id, clubId: 'club_1', minutesPlayed: 90, rating: 7.5,
      goals: 0, assists: 0, yellowCards: 0, redCards: 0,
    });
    const resLow = PlayerProgressionEngine.applyMatchProgression(pLow, {
      playerId: pLow.id, clubId: 'club_1', minutesPlayed: 90, rating: 7.5,
      goals: 0, assists: 0, yellowCards: 0, redCards: 0,
    });

    assert.ok(resHigh.earnedXp > resLow.earnedXp);
  });

  await t.test('6. FootballWorld initializes and preserves personalities across save/reload', async () => {
    const comp: SimCompetition = {
      id: 'comp_1', name: 'League 1', code: 'L1', country: 'England',
      tier: 1, reputation: 80, format: 'LEAGUE', teamsCount: 2,
      relegationSlots: 0, promotionSlots: 0, continentalSlots: 0, active: true,
    };
    const club: SimClub = { id: 'club_1', name: 'Test FC', shortName: 'TFC', competitionId: 'comp_1', reputation: 70 };
    const player = makePlayer('p_world_1');

    const world = new FootballWorld([comp], [club], [player], [], { seed: 7777 });
    assert.ok(world.players[0].personality);
    const saved = world.serializeWorld();
    assert.ok(saved.players[0].personality);

    const restored = new FootballWorld([], [], [], [], { seed: 1 });
    await restored.loadWorld({
      save: async () => {},
      load: async () => saved,
    });
    assert.deepEqual(restored.players[0].personality, world.players[0].personality);
  });
});
