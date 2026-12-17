import test from 'node:test';
import assert from 'node:assert';
import { MatchSimulator } from '@fbm/engine';
import { CareerService } from '../src/server/services/career.service.ts';
import { TacticsService } from '../src/server/services/tactics.service.ts';
import { SquadService } from '../src/server/services/squad.service.ts';

test('Tactics & Match Engine Sensitivity Test Suite', async (t) => {
  const testClubId = '11'; // Arsenal FC

  // 1. Career setup
  const career = await CareerService.createCareer({
    managerName: 'Tactical Test Manager',
    nationality: 'Spain',
    tacticalPhilosophy: 'GEGENPRESS',
    clubId: testClubId,
  });
  const saveId = career.saveId;

  await t.test('1. Custom human lineup: starters and tactics are wired into MatchSimulator', async () => {
    const tacticsBefore = await TacticsService.getTactics(saveId);
    const starterIds = tacticsBefore.starters.map((p) => p.id);
    assert.strictEqual(starterIds.length, 11, 'Lineup must have 11 starters');

    // Persist explicit lineup & tactics to FootballWorld
    await TacticsService.updateLineup(saveId, {
      formation: tacticsBefore.formation,
      starters: starterIds,
      substitutes: tacticsBefore.substitutes.map((s) => s.id),
      captainId: tacticsBefore.captainId,
      roles: tacticsBefore.roles,
      tactics: tacticsBefore.tactics,
      expectedVersion: tacticsBefore.version,
    });

    const { world } = await CareerService.loadCareerWorld(saveId);
    const humanLineup = world.getHumanLineup(testClubId);
    assert.ok(humanLineup, 'FootballWorld must have human lineup registered');
    assert.strictEqual(humanLineup.starters.length, 11);
    assert.deepStrictEqual(
      humanLineup.starters.map((p) => p.id),
      starterIds,
      'World humanLineup must exactly match TacticsService starters'
    );
  });

  await t.test('2. Condition Decay: High-tempo high-pressing tactics expend significantly more condition than low-tempo cautious tactics', async () => {
    const overview = await SquadService.getSquadOverview(saveId);
    const squad = overview.players;
    const gk = squad.find((p) => p.primaryPosition === 'GK')!;
    const outfield = squad.filter((p) => p.primaryPosition !== 'GK').slice(0, 10);

    // Build fresh test starters with 100% condition
    const createStarters = (prefix: string = '') => [gk, ...outfield].map((p, idx) => ({
      id: prefix ? `${prefix}_${p.id}_${idx}` : p.id,
      name: prefix ? `Opponent Player ${idx}` : p.name,
      primaryPosition: p.primaryPosition,
      overallRating: p.overallRating,
      potentialRating: p.potentialRating,
      condition: 100,
      attributes: {
        pace: 75,
        stamina: 75,
        strength: 75,
        agility: 75,
        passing: 75,
        tackling: 75,
        finishing: 75,
        heading: 75,
        positioning: 75,
        vision: 75,
        naturalFitness: 75,
      },
    }));

    // Sim 1: High Intensity (FAST tempo + HIGH pressing)
    const highIntensityStarters = createStarters();
    const highIntensityOpponent = createStarters('opp1');
    const resultHigh = MatchSimulator.simulate(
      {
        clubId: 'club_high',
        clubName: 'High Press FC',
        tactics: {
          formation: '4-3-3',
          mentality: 'VERY_ATTACKING',
          tempo: 'FAST',
          pressingIntensity: 'HIGH',
        },
        starters: highIntensityStarters as any,
        substitutes: [],
      },
      {
        clubId: 'club_opp1',
        clubName: 'Opponent 1 FC',
        tactics: { formation: '4-4-2', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: highIntensityOpponent as any,
        substitutes: [],
      },
      42
    );

    // Sim 2: Low Intensity (SLOW tempo + LOW pressing)
    const lowIntensityStarters = createStarters();
    const lowIntensityOpponent = createStarters('opp2');
    const resultLow = MatchSimulator.simulate(
      {
        clubId: 'club_low',
        clubName: 'Low Block FC',
        tactics: {
          formation: '5-3-2',
          mentality: 'VERY_DEFENSIVE',
          tempo: 'SLOW',
          pressingIntensity: 'LOW',
        },
        starters: lowIntensityStarters as any,
        substitutes: [],
      },
      {
        clubId: 'club_opp2',
        clubName: 'Opponent 2 FC',
        tactics: { formation: '4-4-2', mentality: 'BALANCED', tempo: 'NORMAL', pressingIntensity: 'BALANCED' },
        starters: lowIntensityOpponent as any,
        substitutes: [],
      },
      42
    );

    // Calculate average condition decay for outfield starters
    const avgEndConditionHigh =
      highIntensityStarters.reduce((acc, p) => acc + (p.condition ?? 100), 0) / highIntensityStarters.length;
    const avgEndConditionLow =
      lowIntensityStarters.reduce((acc, p) => acc + (p.condition ?? 100), 0) / lowIntensityStarters.length;

    const conditionLossHigh = 100 - avgEndConditionHigh;
    const conditionLossLow = 100 - avgEndConditionLow;

    assert.ok(
      avgEndConditionHigh < 100,
      `High intensity starters must experience condition decay (was ${avgEndConditionHigh.toFixed(1)}%)`
    );
    assert.ok(
      avgEndConditionLow < 100,
      `Low intensity starters must experience condition decay (was ${avgEndConditionLow.toFixed(1)}%)`
    );
    assert.ok(
      conditionLossHigh > conditionLossLow * 1.3,
      `High-tempo pressing must expend >30% more condition than low-tempo defense. High loss: ${conditionLossHigh.toFixed(1)}%, Low loss: ${conditionLossLow.toFixed(1)}%`
    );
  });

  await t.test('3. Daily Recovery: Fatigued players recover condition over time via RecoveryEngine', async () => {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const targetPlayer = world.players.find((p) => p.clubId === testClubId && !p.isInjured)!;
    assert.ok(targetPlayer, 'Must find player to test fatigue recovery');

    // Simulate fatigue from match (drop condition to 75%)
    targetPlayer.condition = 75;
    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    // Check squad overview reflects fatigued condition
    const overviewBefore = await SquadService.getPlayerProfile(saveId, targetPlayer.id);
    assert.strictEqual(overviewBefore.condition, 75, 'Condition must be 75% before recovery');

    // Advance 1 calendar day
    await CareerService.advanceCareerDay(saveId, undefined, { mode: 'DAY', humanMatchPolicy: 'SIMULATE_ALL' });

    // Verify condition has recovered
    const overviewAfter = await SquadService.getPlayerProfile(saveId, targetPlayer.id);
    assert.ok(
      overviewAfter.condition > 75,
      `Condition must increase after 1 day of recovery (was 75, now ${overviewAfter.condition})`
    );
    assert.ok(
      overviewAfter.condition <= 100,
      `Condition must not exceed 100% (got ${overviewAfter.condition})`
    );
  });
});
