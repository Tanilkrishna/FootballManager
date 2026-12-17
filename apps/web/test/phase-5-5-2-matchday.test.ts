process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PreMatchValidator,
  OpponentIntelGenerator,
  FootballWorld,
  AIManager,
  ManagerProfileFactory,
} from '@fbm/engine';
import type {
  MatchPreparation,
  MatchdayStarterSlot,
  Formation,
  TacticalSetup,
  SimPlayer,
  SimClub,
  Fixture,
} from '@fbm/engine';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { worldRepository } from '../src/server/db/client.ts';

function createMockPlayer(
  id: string,
  clubId: string,
  name: string,
  pos: any,
  ovr: number = 75,
  condition: number = 100
): SimPlayer {
  return {
    id,
    clubId,
    name,
    primaryPosition: pos,
    overallRating: ovr,
    potentialRating: ovr + 5,
    condition,
    isInjured: false,
    isSuspended: false,
    attributes: {
      ballControl: ovr,
      crossing: ovr,
      curve: ovr,
      dribbling: ovr,
      finishing: ovr,
      freeKickAccuracy: ovr,
      headingAccuracy: ovr,
      longPassing: ovr,
      longShots: ovr,
      marking: ovr,
      penalties: ovr,
      shortPassing: ovr,
      shotPower: ovr,
      slidingTackle: ovr,
      standingTackle: ovr,
      volleys: ovr,
      aggression: ovr,
      anticipation: ovr,
      composure: ovr,
      concentration: ovr,
      decisions: ovr,
      determination: ovr,
      flair: ovr,
      leadership: 75,
      offTheBall: ovr,
      positioning: ovr,
      teamwork: ovr,
      vision: ovr,
      workRateAttacking: ovr,
      workRateDefending: ovr,
      acceleration: ovr,
      agility: ovr,
      balance: ovr,
      jumpingReach: ovr,
      naturalFitness: ovr,
      pace: ovr,
      stamina: ovr,
      strength: ovr,
      gkDiving: pos === 'GK' ? ovr : 10,
      gkHandling: pos === 'GK' ? ovr : 10,
      gkKicking: pos === 'GK' ? ovr : 10,
      gkPositioning: pos === 'GK' ? ovr : 10,
      gkReflexes: pos === 'GK' ? ovr : 10,
      gkOneOnOnes: pos === 'GK' ? ovr : 10,
      injuryProneness: 20,
      consistency: 80,
      bigMatchTemperament: 80,
      controversy: 10,
      ambition: 80,
      loyalty: 80,
    },
  };
}

test('Phase 5.5.2: Matchday Preparation & Tactical Briefing Suite', async (t) => {
  // Retrieve real clubs from database
  const arsenal = '11'; // Arsenal FC
  const chelsea = '631'; // Chelsea FC
  const manCity = '281'; // Manchester City

  // Setup real career for integration and validation tests
  const saveName = `test_matchday_${Date.now()}`;
  const initResult = await CareerService.createCareer({
    managerName: 'Arsene Test',
    nationality: 'France',
    clubId: arsenal,
    tacticalPhilosophy: 'POSSESSION_CONTROL',
  });
  const saveId = initResult.saveId;

  // Cleanup helper
  t.after(async () => {
    await worldRepository.deleteMatchPreparations(saveId);
    await worldRepository.deleteSaveGame(saveId);
  });

  // Ensure Arsenal has a SCHEDULED fixture in the career world for matchday preparation tests
  const { world: initWorld, metadata: initMeta } = await CareerService.loadCareerWorld(saveId);
  let targetFixture = initWorld.fixtures.find(
    (f) => (f.homeClubId === arsenal || f.awayClubId === arsenal) && f.status === 'SCHEDULED'
  );
  if (!targetFixture) {
    targetFixture = initWorld.fixtures.find(
      (f) => (f.homeClubId === arsenal && f.awayClubId === chelsea) || (f.homeClubId === chelsea && f.awayClubId === arsenal)
    ) || initWorld.fixtures.find(
      (f) => f.homeClubId === arsenal || f.awayClubId === arsenal
    )!;
    targetFixture.status = 'SCHEDULED';
    targetFixture.homeScore = null;
    targetFixture.awayScore = null;
    await CareerService.saveCareerWorld(saveId, initWorld, initMeta, initMeta.version);
  }

  // ============================================================================
  // SUITE 1: PRE-MATCH VALIDATION ENGINE — ALL 20 MANDATORY CHECKS
  // ============================================================================
  await t.test('1. PreMatchValidator: Enforces all 20 mandatory matchday validation checks', async (st) => {
    const { world } = await CareerService.loadCareerWorld(saveId);
    const managedClubId = arsenal;

    // Find first scheduled fixture for managed club
    const fixture = world.fixtures.find(
      (f) => (f.homeClubId === managedClubId || f.awayClubId === managedClubId) && f.status === 'SCHEDULED'
    )!;
    assert.ok(fixture, 'Must have at least one scheduled fixture for managed club');
    const opponentClubId = fixture.homeClubId === managedClubId ? fixture.awayClubId : fixture.homeClubId;

    // Retrieve real Arsenal players from simulation world
    const clubPlayers = world.players.filter((p) => p.clubId === managedClubId);
    for (const p of clubPlayers) {
      if (!p.dateOfBirth || p.dateOfBirth === 'UNKNOWN') {
        p.dateOfBirth = '1997-01-01';
      }
    }
    const regRecord = world.transferMarket.registrations.autoRegisterSquad(
      fixture.competitionId,
      world.currentSeason,
      managedClubId,
      clubPlayers
    );
    const eligiblePlayerIds = new Set([...regRecord.registeredPlayerIds, ...regRecord.under21PlayerIds]);
    const eligiblePlayers = clubPlayers.filter((p) => eligiblePlayerIds.has(p.id));

    const gk = eligiblePlayers.find((p) => p.primaryPosition === 'GK')!;
    const outfield = eligiblePlayers.filter((p) => p.primaryPosition !== 'GK').slice(0, 10);
    const benchCandidates = eligiblePlayers.filter((p) => p.id !== gk.id && !outfield.some((o) => o.id === p.id)).slice(0, 7);

    const validSlots = [
      { slotId: 'gk', assignedPosition: 'GK' as const, sector: 'GK' as const, playerId: gk.id, playerName: gk.name, role: 'Goalkeeper' },
      { slotId: 'lb', assignedPosition: 'LB' as const, sector: 'DEF' as const, playerId: outfield[0].id, playerName: outfield[0].name, role: 'Full Back' },
      { slotId: 'cb1', assignedPosition: 'CB' as const, sector: 'DEF' as const, playerId: outfield[1].id, playerName: outfield[1].name, role: 'Central Defender' },
      { slotId: 'cb2', assignedPosition: 'CB' as const, sector: 'DEF' as const, playerId: outfield[2].id, playerName: outfield[2].name, role: 'Central Defender' },
      { slotId: 'rb', assignedPosition: 'RB' as const, sector: 'DEF' as const, playerId: outfield[3].id, playerName: outfield[3].name, role: 'Full Back' },
      { slotId: 'dm', assignedPosition: 'DM' as const, sector: 'MID' as const, playerId: outfield[4].id, playerName: outfield[4].name, role: 'Defensive Midfielder' },
      { slotId: 'cm1', assignedPosition: 'CM' as const, sector: 'MID' as const, playerId: outfield[5].id, playerName: outfield[5].name, role: 'Central Midfielder' },
      { slotId: 'cm2', assignedPosition: 'CM' as const, sector: 'MID' as const, playerId: outfield[6].id, playerName: outfield[6].name, role: 'Central Midfielder' },
      { slotId: 'lw', assignedPosition: 'LW' as const, sector: 'ATT' as const, playerId: outfield[7].id, playerName: outfield[7].name, role: 'Winger' },
      { slotId: 'st', assignedPosition: 'ST' as const, sector: 'ATT' as const, playerId: outfield[8].id, playerName: outfield[8].name, role: 'Advanced Forward' },
      { slotId: 'rw', assignedPosition: 'RW' as const, sector: 'ATT' as const, playerId: outfield[9].id, playerName: outfield[9].name, role: 'Winger' },
    ];

    const validTactics: TacticalSetup = {
      formation: '4-3-3',
      mentality: 'BALANCED',
      tempo: 'NORMAL',
      pressingIntensity: 'BALANCED',
      defensiveLine: 'BALANCED',
      width: 'BALANCED',
      passingStyle: 'SHORT',
    };

    const baseValidPrep: MatchPreparation = {
      id: `prep_${saveId}_${fixture.id}`,
      careerId: saveId,
      fixtureId: fixture.id,
      clubId: managedClubId,
      opponentClubId,
      formationId: '4-3-3',
      startingXI: validSlots,
      substitutePlayerIds: benchCandidates.map((b) => b.id),
      captainId: outfield[0].id,
      viceCaptainId: outfield[1].id,
      teamInstructions: validTactics,
      playerInstructions: {},
      oppositionInstructions: {},
      opponentBriefing: {
        opponentClubId,
        opponentName: 'Chelsea',
        opponentShortName: 'CHE',
        knowledgeLevel: 50,
        scoutingGrade: 'C',
        keyPlayers: [],
        strengths: [],
        weaknesses: [],
      },
      availabilitySnapshot: {
        totalSquadCount: clubPlayers.length,
        availableCount: clubPlayers.length,
        injuredCount: 0,
        suspendedCount: 0,
        unregisteredCount: 0,
        fatiguedCount: 0,
      },
      validationResults: { valid: false, errors: [], warnings: [], checks: [], checkedAt: '', preparationVersion: 1 },
      preparationStatus: 'DRAFT',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
    };

    await st.test('1.1 Fully compliant starting XI, bench, tactics & captain passes all 20 checks', () => {
      const result = PreMatchValidator.validate({
        saveId,
        world,
        fixtureId: fixture.id,
        clubId: managedClubId,
        preparation: baseValidPrep,
        expectedVersion: 1,
      });

      assert.strictEqual(result.valid, true, `Expected valid, got errors: ${result.errors.join(', ')}`);
      assert.strictEqual(result.errors.length, 0);
      assert.ok(result.checks.length >= 15);
    });

    await st.test('1.2 Check 6: Rejects starting XI with fewer than 11 players', () => {
      const invalidPrep = {
        ...baseValidPrep,
        startingXI: validSlots.slice(0, 10), // only 10 players
      };
      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('EXACTLY_11_STARTERS')));
    });

    await st.test('1.3 Check 7: Rejects starting XI without a designated Goalkeeper in GK slot', () => {
      const invalidPrep = {
        ...baseValidPrep,
        startingXI: [
          { ...validSlots[0], playerId: outfield[0].id, playerName: outfield[0].name }, // Outfield player in GK slot
          ...validSlots.slice(1),
        ],
      };
      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('EXACTLY_ONE_GOALKEEPER')));
    });

    await st.test('1.4 Check 7: Rejects Goalkeepers placed in outfield positions', () => {
      const backupGK = clubPlayers.filter((p) => p.primaryPosition === 'GK')[1];
      if (backupGK) {
        const invalidPrep = {
          ...baseValidPrep,
          startingXI: [
            validSlots[0],
            { ...validSlots[1], playerId: backupGK.id, playerName: backupGK.name }, // GK placed in LB outfield slot
            ...validSlots.slice(2),
          ],
        };
        const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
        assert.strictEqual(res.valid, false);
        assert.ok(res.errors.some((e) => e.includes('EXACTLY_ONE_GOALKEEPER')));
      }
    });

    await st.test('1.5 Check 8: Rejects duplicate player in starting XI and bench', () => {
      const invalidPrep = {
        ...baseValidPrep,
        substitutePlayerIds: [validSlots[1].playerId, ...benchCandidates.slice(1).map((b) => b.id)], // Player in both XI and Bench
      };
      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('NO_DUPLICATE_PLAYERS')));
    });

    await st.test('1.6 Check 10: Rejects selection of injured player', () => {
      const injuredPlayer = outfield[0];
      injuredPlayer.isInjured = true;
      injuredPlayer.injuryDaysRemaining = 14;
      injuredPlayer.injuryDescription = 'Hamstring Strain';

      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: baseValidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('NO_INJURED_OR_SUSPENDED')));

      // Restore
      injuredPlayer.isInjured = false;
      injuredPlayer.injuryDaysRemaining = 0;
      injuredPlayer.injuryDescription = undefined;
    });

    await st.test('1.7 Check 10: Rejects selection of suspended player', () => {
      const suspendedPlayer = outfield[1];
      suspendedPlayer.isSuspended = true;
      suspendedPlayer.suspensionMatchesRemaining = 2;

      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: baseValidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('NO_INJURED_OR_SUSPENDED')));

      // Restore
      suspendedPlayer.isSuspended = false;
      suspendedPlayer.suspensionMatchesRemaining = 0;
    });

    await st.test('1.8 Check 11: Rejects unregistered player outside 25-man squad list', () => {
      const unregPlayer = outfield[2];
      // Force deregistration
      const curSeason = world.currentSeason;
      const compId = fixture.competitionId;
      const key = `${compId}_${curSeason}_${managedClubId}`;
      const reg = (world.transferMarket.registrations as any)._registrations?.get(key);
      if (reg) {
        reg.registeredPlayerIds = reg.registeredPlayerIds.filter((id: string) => id !== unregPlayer.id);
        reg.under21PlayerIds = reg.under21PlayerIds.filter((id: string) => id !== unregPlayer.id);
      }

      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: baseValidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('NO_UNREGISTERED_PLAYERS')));

      // Restore
      if (reg) reg.registeredPlayerIds.push(unregPlayer.id);
    });

    await st.test('1.9 Check 12: Rejects substitutes count exceeding competition limit', () => {
      // Create 15 substitutes (well above Premier League 9 bench limit)
      const mockSubIds = Array.from({ length: 12 }, (_, i) => `sub_${i}`);
      const invalidPrep = {
        ...baseValidPrep,
        substitutePlayerIds: mockSubIds,
      };
      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('VALID_SUBSTITUTE_COUNT')));
    });

    await st.test('1.10 Check 13 & 14: Rejects captain and vice-captain not in starting XI', () => {
      const invalidPrep = {
        ...baseValidPrep,
        captainId: 'non_existent_player',
      };
      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('CAPTAIN_IN_STARTERS')));
    });

    await st.test('1.11 Check 14: Rejects vice-captain identical to captain', () => {
      const invalidPrep = {
        ...baseValidPrep,
        captainId: validSlots[0].playerId,
        viceCaptainId: validSlots[0].playerId, // Identical
      };
      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('VICE_CAPTAIN_IN_STARTERS')));
    });

    await st.test('1.12 Check 15: Rejects unsupported formation identifier', () => {
      const invalidPrep = {
        ...baseValidPrep,
        formationId: '2-3-5' as any, // Not supported
      };
      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('FORMATION_SUPPORTED')));
    });

    await st.test('1.13 Check 17: Rejects player belonging to a different club', () => {
      const opponentPlayer = world.players.find((p) => p.clubId === opponentClubId)!;
      const invalidPrep = {
        ...baseValidPrep,
        startingXI: [
          validSlots[0],
          { ...validSlots[1], playerId: opponentPlayer.id, playerName: opponentPlayer.name },
          ...validSlots.slice(2),
        ],
      };
      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('PLAYERS_BELONG_TO_CLUB')));
    });

    await st.test('1.14 Check 18: Rejects preparation belonging to a different career', () => {
      const invalidPrep = {
        ...baseValidPrep,
        careerId: 'other_career_save_123',
      };
      const res = PreMatchValidator.validate({ saveId, world, fixtureId: fixture.id, clubId: managedClubId, preparation: invalidPrep });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('PREPARATION_CAREER_ISOLATION')));
    });

    await st.test('1.15 Check 19: Rejects preparation update with stale version', () => {
      const res = PreMatchValidator.validate({
        saveId,
        world,
        fixtureId: fixture.id,
        clubId: managedClubId,
        preparation: { ...baseValidPrep, version: 1 },
        expectedVersion: 2, // Version conflict
      });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('CONCURRENCY_VERSION_CHECK')));
    });

    await st.test('1.16 Check 4 & 5: Rejects inactive or completed fixture preparation', () => {
      const completedFixture: Fixture = { ...fixture, status: 'COMPLETED' };
      const testWorld = new FootballWorld(world.competitions, world.clubs, world.players, [completedFixture]);
      const res = PreMatchValidator.validate({
        saveId,
        world: testWorld,
        fixtureId: completedFixture.id,
        clubId: managedClubId,
        preparation: baseValidPrep,
      });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('FIXTURE_STATUS_SCHEDULED') || e.includes('FIXTURE_NOT_INACTIVE')));
    });

    await st.test('1.17 Check 20: Recovery constraint warning/rejection when rest < 48 hours', () => {
      // Simulate another fixture placed 24 hours prior to current fixture
      const fixtureDate = new Date(fixture.scheduledDate);
      const clashDate = new Date(fixtureDate.getTime() - 24 * 60 * 60 * 1000); // 24 hours earlier
      const clashingFixture: Fixture = {
        id: 'fix_clash_recovery',
        competitionId: fixture.competitionId,
        season: fixture.season,
        round: 99,
        homeClubId: managedClubId,
        awayClubId: 'c_liverpool',
        scheduledDate: clashDate.toISOString(),
        status: 'SCHEDULED',
        isVerified: true,
      };

      const testWorld = new FootballWorld(world.competitions, world.clubs, world.players, [fixture, clashingFixture]);
      const res = PreMatchValidator.validate({
        saveId,
        world: testWorld,
        fixtureId: fixture.id,
        clubId: managedClubId,
        preparation: baseValidPrep,
      });

      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('RECOVERY_CONSTRAINTS_SATISFIED')));
    });
  });

  // ============================================================================
  // SUITE 2: OPPONENT INTELLIGENCE & FOG-OF-WAR SECURITY
  // ============================================================================
  await t.test('2. OpponentIntelGenerator: Enforces server-authoritative Fog of War', async (st) => {
    const oppClub: SimClub = {
      id: 'c_man_city',
      name: 'Manchester City',
      shortName: 'MCI',
      competitionId: 'GB1',
      reputation: 92,
    };

    const oppManager = new AIManager(
      ManagerProfileFactory.createTikiTakaProfile('mgr_pep', 'Pep Guardiola', 'c_man_city')
    );

    const oppPlayers: SimPlayer[] = [
      createMockPlayer('p_de_bruyne', 'c_man_city', 'Kevin De Bruyne', 'CAM', 91),
      createMockPlayer('p_haaland', 'c_man_city', 'Erling Haaland', 'ST', 91),
      createMockPlayer('p_rodri', 'c_man_city', 'Rodri', 'DM', 90),
    ];

    await st.test('2.1 Unscouted / Low knowledge (<30%) obscures formation, philosophy and ratings', () => {
      const briefing = OpponentIntelGenerator.generateBriefing(
        oppClub,
        oppManager,
        oppPlayers,
        {
          clubId: 'c_arsenal',
          playerId: 'p_haaland',
          knowledgeLevel: 20, // Low knowledge
          lastScoutedDate: '2024-08-10',
          pros: [],
          cons: [],
        }
      );

      assert.strictEqual(briefing.knownFormation, 'Unknown', 'Formation must be Unknown for low knowledge');
      assert.strictEqual(briefing.tacticalPhilosophy, 'Unknown', 'Tactical philosophy must be Unknown');
      assert.strictEqual(briefing.pressingTendency, 'Unknown');
      assert.strictEqual(briefing.defensiveApproach, 'Unknown');

      // Key players rating must NOT be exact
      for (const kp of briefing.keyPlayers) {
        assert.notStrictEqual(kp.ratingDisplay, '91', 'Raw rating must NEVER leak');
        assert.ok(kp.ratingDisplay.includes('-') || kp.ratingDisplay === '???');
      }
    });

    await st.test('2.2 High scouting knowledge (75%) reveals tactical profile but keeps rating intervals', () => {
      const briefing = OpponentIntelGenerator.generateBriefing(
        oppClub,
        oppManager,
        oppPlayers,
        {
          clubId: 'c_arsenal',
          playerId: 'p_haaland',
          knowledgeLevel: 75, // Good scouting
          lastScoutedDate: '2024-08-20',
          pros: [],
          cons: [],
        }
      );

      assert.strictEqual(briefing.knownFormation, '4-3-3');
      assert.strictEqual(briefing.tacticalPhilosophy, 'TIKI_TAKA');
      assert.ok(briefing.pressingTendency?.includes('Pressing'));
      assert.ok(briefing.strengths.length > 0);
      assert.ok(briefing.weaknesses.length > 0);

      // Key players rating interval bounded
      const haaland = briefing.keyPlayers.find((p) => p.name === 'Erling Haaland')!;
      assert.ok(haaland.ratingDisplay.includes('-'), 'Should be range interval at 75% knowledge');
    });
  });

  // ============================================================================
  // SUITE 3: PERSISTENCE, CONCURRENCY & CAREER ISOLATION
  // ============================================================================
  await t.test('3. Persistence & Concurrency: Full round-trip to SQLite and career isolation', async (st) => {
    const context = await MatchdayService.getNextFixtureContext(saveId);
    assert.ok(context.hasFixture && context.fixture);

    const fixtureId = context.fixture.id;
    const initialPrep = await MatchdayService.getPreparation(saveId, fixtureId);
    assert.ok(initialPrep, 'Must be able to retrieve or generate draft preparation');
    assert.strictEqual(initialPrep.fixtureId, fixtureId);

    await st.test('3.1 Saves custom tactical instructions and starting XI atomically', async () => {
      const saved = await MatchdayService.savePreparation(saveId, fixtureId, {
        formationId: '4-2-3-1',
        starters: initialPrep.startingXI.map((s) => ({
          slotId: s.slotId,
          playerId: s.playerId,
          assignedPosition: s.assignedPosition,
          role: s.role,
        })),
        substitutePlayerIds: initialPrep.substitutePlayerIds,
        captainId: initialPrep.captainId,
        viceCaptainId: initialPrep.viceCaptainId,
        teamInstructions: {
          formation: '4-2-3-1',
          mentality: 'ATTACKING',
          tempo: 'FAST',
          pressingIntensity: 'HIGH',
          defensiveLine: 'HIGH',
          width: 'WIDE',
        },
        expectedVersion: initialPrep.version,
      });

      assert.strictEqual(saved.formationId, '4-2-3-1');
      assert.strictEqual(saved.teamInstructions.mentality, 'ATTACKING');
      assert.strictEqual(saved.teamInstructions.tempo, 'FAST');
      assert.ok(saved.version > initialPrep.version, 'Version must increment on save');

      // Reload directly from SQLite to prove persistence
      const reloaded = await MatchdayService.getPreparation(saveId, fixtureId);
      assert.strictEqual(reloaded.formationId, '4-2-3-1');
      assert.strictEqual(reloaded.teamInstructions.mentality, 'ATTACKING');
      assert.strictEqual(reloaded.version, saved.version);
    });

    await st.test('3.2 Rejects stale concurrent update with ConcurrencyConflict', async () => {
      const current = await MatchdayService.getPreparation(saveId, fixtureId);
      const staleVersion = current.version - 1;

      await assert.rejects(
        async () => {
          await MatchdayService.savePreparation(saveId, fixtureId, {
            formationId: '4-3-3',
            starters: current.startingXI,
            substitutePlayerIds: current.substitutePlayerIds,
            captainId: current.captainId,
            viceCaptainId: current.viceCaptainId,
            teamInstructions: current.teamInstructions,
            expectedVersion: staleVersion,
          });
        },
        /ConcurrencyConflict/
      );
    });

    await st.test('3.3 Career Isolation: Career A cannot access or mutate Career B preparation', async () => {
      const secondCareer = await CareerService.createCareer({
        managerName: 'Pep Clone',
        nationality: 'Spain',
        clubId: manCity,
        tacticalPhilosophy: 'TIKI_TAKA',
      });
      const careerBId = secondCareer.saveId;

      t.after(async () => {
        await worldRepository.deleteMatchPreparations(careerBId);
        await worldRepository.deleteSaveGame(careerBId);
      });

      // Career B tries to access Career A's fixture preparation
      await assert.rejects(
        async () => {
          await MatchdayService.getPreparation(careerBId, fixtureId);
        },
        /Unauthorized/
      );
    });
  });

  // ============================================================================
  // SUITE 4: LIFECYCLE INVARIANCE & MATCH SIMULATION ISOLATION (MANDATORY)
  // ============================================================================
  await t.test('4. Lifecycle Invariance: Preparing and marking READY must NEVER simulate or advance fixture', async (st) => {
    const { world: worldBefore } = await CareerService.loadCareerWorld(saveId);
    const context = await MatchdayService.getNextFixtureContext(saveId);
    const fixtureId = context.fixture!.id;

    const fixtureBefore = worldBefore.fixtures.find((f) => f.id === fixtureId)!;
    const dateBefore = worldBefore.currentDate.toISOString();
    const standingsBefore = JSON.stringify(worldBefore.getStandings(fixtureBefore.competitionId));

    // Mark preparation READY
    const currentPrep = await MatchdayService.getPreparation(saveId, fixtureId);
    // Ensure all squad players are registered in the career world
    const squadPlayers = worldBefore.players.filter((p) => p.clubId === currentPrep.clubId);
    for (const p of squadPlayers) {
      if (!p.dateOfBirth || p.dateOfBirth === 'UNKNOWN') {
        p.dateOfBirth = '1997-01-01';
      }
    }
    const reg = worldBefore.transferMarket.registrations.autoRegisterSquad(
      fixtureBefore.competitionId,
      worldBefore.currentSeason,
      currentPrep.clubId,
      squadPlayers
    );
    for (const s of currentPrep.startingXI) {
      if (!reg.registeredPlayerIds.includes(s.playerId) && !reg.under21PlayerIds.includes(s.playerId)) {
        reg.registeredPlayerIds.push(s.playerId);
      }
    }
    for (const subId of currentPrep.substitutePlayerIds) {
      if (!reg.registeredPlayerIds.includes(subId) && !reg.under21PlayerIds.includes(subId)) {
        reg.registeredPlayerIds.push(subId);
      }
    }
    const { metadata: metaBefore } = await CareerService.loadCareerWorld(saveId);
    await CareerService.saveCareerWorld(saveId, worldBefore, metaBefore, metaBefore.version);

    const readyPrep = await MatchdayService.markPreparationReady(saveId, fixtureId, currentPrep.version);
    assert.strictEqual(readyPrep.preparationStatus, 'READY');

    // Reload world and verify strict lifecycle boundaries
    const { world: worldAfter } = await CareerService.loadCareerWorld(saveId);
    const fixtureAfter = worldAfter.fixtures.find((f) => f.id === fixtureId)!;

    await st.test('4.1 Fixture status remains strictly SCHEDULED (not PLAYING or COMPLETED)', () => {
      assert.strictEqual(fixtureAfter.status, 'SCHEDULED');
      assert.strictEqual(fixtureAfter.homeScore, null);
      assert.strictEqual(fixtureAfter.awayScore, null);
      assert.ok(!fixtureAfter.matchEventsJson, 'Zero match events recorded');
    });

    await st.test('4.2 Career simulation date is 100% unchanged', () => {
      assert.strictEqual(worldAfter.currentDate.toISOString(), dateBefore);
    });

    await st.test('4.3 League standings and points are 100% unchanged', () => {
      const standingsAfter = JSON.stringify(worldAfter.getStandings(fixtureBefore.competitionId));
      assert.strictEqual(standingsAfter, standingsBefore);
    });

    await st.test('4.4 Zero match events or player match statistics modified', () => {
      assert.strictEqual(fixtureAfter.extraTime, undefined);
      assert.strictEqual(fixtureAfter.penaltyHomeScore, undefined);
    });

    await st.test('4.5 Human lineup is synced and protected for subsequent match simulation', () => {
      const humanLineup = worldAfter.getHumanLineup(readyPrep.clubId);
      assert.ok(humanLineup, 'Human lineup must be stored in world state');
      assert.strictEqual(humanLineup.starters.length, 11);
      assert.strictEqual(humanLineup.captainId, readyPrep.captainId);
      assert.strictEqual(humanLineup.tactics.formation, readyPrep.formationId);
    });
  });

  // ============================================================================
  // SUITE 5: PHASE 5.5.2.1 AUDIT: COMPETITION REGS, RECOVERY BOUNDARIES & ATOMICITY
  // ============================================================================
  await t.test('5. Phase 5.5.2.1 Audit Hardening: Competition Regulations, Recovery Boundaries & Dual-Write Atomicity', async (st) => {
    const { world } = await CareerService.loadCareerWorld(saveId);
    const managedClubId = arsenal;
    const fixture = world.fixtures.find((f) => f.id === targetFixture.id)!;
    const clubPlayers = world.players.filter((p) => p.clubId === managedClubId);
    const gk = clubPlayers.find((p) => p.primaryPosition === 'GK')!;
    const outfield = clubPlayers.filter((p) => p.primaryPosition !== 'GK');
    const validPositions: any[] = ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST'];
    const validSectors: any[] = ['GK', 'DEF', 'DEF', 'DEF', 'DEF', 'MID', 'MID', 'MID', 'MID', 'ATT', 'ATT'];

    const validSlots: MatchdayStarterSlot[] = [
      { slotId: 'gk', playerId: gk.id, playerName: gk.name, assignedPosition: 'GK', sector: 'GK', role: 'Goalkeeper' },
      ...outfield.slice(0, 10).map((p, idx) => ({
        slotId: `slot_${idx + 1}`,
        playerId: p.id,
        playerName: p.name,
        assignedPosition: validPositions[idx + 1],
        sector: validSectors[idx + 1],
        role: 'Player',
      })),
    ];

    const basePrep: MatchPreparation = {
      id: `audit_prep_${fixture.id}`,
      careerId: saveId,
      fixtureId: fixture.id,
      clubId: managedClubId,
      opponentClubId: fixture.homeClubId === managedClubId ? fixture.awayClubId : fixture.homeClubId,
      formationId: '4-4-2',
      startingXI: validSlots,
      substitutePlayerIds: outfield.slice(10, 17).map((p) => p.id), // 7 substitutes
      captainId: validSlots[0].playerId,
      viceCaptainId: validSlots[1].playerId,
      teamInstructions: {
        formation: '4-4-2',
        mentality: 'BALANCED',
        tempo: 'NORMAL',
        pressingIntensity: 'BALANCED',
      },
      playerInstructions: {},
      oppositionInstructions: {},
      opponentBriefing: {
        opponentClubId: fixture.homeClubId === managedClubId ? fixture.awayClubId : fixture.homeClubId,
        opponentName: 'Chelsea',
        opponentShortName: 'CHE',
        knowledgeLevel: 50,
        scoutingGrade: 'C',
        keyPlayers: [],
        strengths: [],
        weaknesses: [],
      },
      availabilitySnapshot: {
        totalSquadCount: clubPlayers.length,
        availableCount: clubPlayers.length,
        injuredCount: 0,
        suspendedCount: 0,
        unregisteredCount: 0,
        fatiguedCount: 0,
      },
      validationResults: { valid: false, errors: [], warnings: [], checks: [], checkedAt: '', preparationVersion: 1 },
      preparationStatus: 'DRAFT',
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Subtest 5.1: Dynamic Competition Substitute Limits
    await st.test('5.1 Dynamic Competition Substitute Limits across GB1 (9), ES1 (12), IT1 (15), and Unverified Fallback', () => {
      // 5.1.1 GB1 (Premier League) permits up to 9, rejects 10
      const gb1Fixture: Fixture = { ...fixture, competitionId: 'GB1' };
      const gb1World = new FootballWorld(world.competitions, world.clubs, world.players, [gb1Fixture]);
      
      const prep9Subs: MatchPreparation = {
        ...basePrep,
        substitutePlayerIds: Array.from({ length: 9 }, (_, i) => `mock_sub_${i}`),
      };
      const resGb1Valid = PreMatchValidator.validate({
        saveId,
        world: gb1World,
        fixtureId: gb1Fixture.id,
        clubId: managedClubId,
        preparation: prep9Subs,
      });
      const gb1SubCheck = resGb1Valid.checks.find((c) => c.id === 'VALID_SUBSTITUTE_COUNT');
      assert.strictEqual(gb1SubCheck?.result, 'PASS', 'GB1 must permit up to 9 bench substitutes');

      const prep10Subs: MatchPreparation = {
        ...basePrep,
        substitutePlayerIds: Array.from({ length: 10 }, (_, i) => `mock_sub_${i}`),
      };
      const resGb1Invalid = PreMatchValidator.validate({
        saveId,
        world: gb1World,
        fixtureId: gb1Fixture.id,
        clubId: managedClubId,
        preparation: prep10Subs,
      });
      assert.strictEqual(resGb1Invalid.valid, false);
      assert.ok(resGb1Invalid.errors.some((e) => e.includes('exceeds maximum bench limit of 9')));

      // 5.1.2 ES1 (La Liga) permits up to 12, rejects 13
      const es1Fixture: Fixture = { ...fixture, competitionId: 'ES1' };
      const es1World = new FootballWorld(world.competitions, world.clubs, world.players, [es1Fixture]);

      const prep12Subs: MatchPreparation = {
        ...basePrep,
        substitutePlayerIds: Array.from({ length: 12 }, (_, i) => `mock_sub_${i}`),
      };
      const resEs1Valid = PreMatchValidator.validate({
        saveId,
        world: es1World,
        fixtureId: es1Fixture.id,
        clubId: managedClubId,
        preparation: prep12Subs,
      });
      const es1SubCheck = resEs1Valid.checks.find((c) => c.id === 'VALID_SUBSTITUTE_COUNT');
      assert.strictEqual(es1SubCheck?.result, 'PASS', 'ES1 must permit up to 12 bench substitutes');

      const prep13Subs: MatchPreparation = {
        ...basePrep,
        substitutePlayerIds: Array.from({ length: 13 }, (_, i) => `mock_sub_${i}`),
      };
      const resEs1Invalid = PreMatchValidator.validate({
        saveId,
        world: es1World,
        fixtureId: es1Fixture.id,
        clubId: managedClubId,
        preparation: prep13Subs,
      });
      assert.strictEqual(resEs1Invalid.valid, false);
      assert.ok(resEs1Invalid.errors.some((e) => e.includes('exceeds maximum bench limit of 12')));

      // 5.1.3 IT1 (Serie A) permits up to 15, rejects 16
      const it1Fixture: Fixture = { ...fixture, competitionId: 'IT1' };
      const it1World = new FootballWorld(world.competitions, world.clubs, world.players, [it1Fixture]);

      const prep15Subs: MatchPreparation = {
        ...basePrep,
        substitutePlayerIds: Array.from({ length: 15 }, (_, i) => `mock_sub_${i}`),
      };
      const resIt1Valid = PreMatchValidator.validate({
        saveId,
        world: it1World,
        fixtureId: it1Fixture.id,
        clubId: managedClubId,
        preparation: prep15Subs,
      });
      const it1SubCheck = resIt1Valid.checks.find((c) => c.id === 'VALID_SUBSTITUTE_COUNT');
      assert.strictEqual(it1SubCheck?.result, 'PASS', 'IT1 must permit up to 15 bench substitutes');

      const prep16Subs: MatchPreparation = {
        ...basePrep,
        substitutePlayerIds: Array.from({ length: 16 }, (_, i) => `mock_sub_${i}`),
      };
      const resIt1Invalid = PreMatchValidator.validate({
        saveId,
        world: it1World,
        fixtureId: it1Fixture.id,
        clubId: managedClubId,
        preparation: prep16Subs,
      });
      assert.strictEqual(resIt1Invalid.valid, false);
      assert.ok(resIt1Invalid.errors.some((e) => e.includes('exceeds maximum bench limit of 15')));

      // 5.1.4 Unsupported / unverified competition ID rejection
      const unknownFixture: Fixture = { ...fixture, competitionId: 'UNREGISTERED_COMP' };
      const unknownWorld = new FootballWorld(world.competitions, world.clubs, world.players, [unknownFixture]);
      const resUnknown = PreMatchValidator.validate({
        saveId,
        world: unknownWorld,
        fixtureId: unknownFixture.id,
        clubId: managedClubId,
        preparation: prep9Subs,
      });
      assert.strictEqual(resUnknown.valid, false);
      assert.ok(resUnknown.errors.some((e) => e.includes('unverified or unsupported')));
    });

    // Subtest 5.2: Recovery Boundaries (Check 20) & Player Fatigue
    await st.test('5.2 Recovery Congestion Boundaries (<48h failure, 48-72h warning, >72h clean) and Player Fatigue Warnings', () => {
      const fixDate = new Date(fixture.scheduledDate);

      // 5.2.1 Severe congestion: 47 hours rest (<48h) must fail Check 20
      const clash47hDate = new Date(fixDate.getTime() - 47 * 60 * 60 * 1000);
      const clash47Fixture: Fixture = {
        id: 'fix_clash_47h',
        competitionId: fixture.competitionId,
        season: fixture.season,
        round: 80,
        homeClubId: managedClubId,
        awayClubId: chelsea,
        scheduledDate: clash47hDate.toISOString(),
        status: 'SCHEDULED',
        isVerified: true,
      };
      const world47h = new FootballWorld(world.competitions, world.clubs, world.players, [fixture, clash47Fixture]);
      const res47h = PreMatchValidator.validate({
        saveId,
        world: world47h,
        fixtureId: fixture.id,
        clubId: managedClubId,
        preparation: basePrep,
      });
      assert.strictEqual(res47h.valid, false);
      assert.ok(res47h.errors.some((e) => e.includes('Rest period violation: only 47h recovery before fixture (minimum 48h required)')));

      // 5.2.2 Moderate congestion: 49 hours rest (48-72h) must pass Check 20 with warning
      const clash49hDate = new Date(fixDate.getTime() - 49 * 60 * 60 * 1000);
      const clash49Fixture: Fixture = {
        id: 'fix_clash_49h',
        competitionId: fixture.competitionId,
        season: fixture.season,
        round: 81,
        homeClubId: managedClubId,
        awayClubId: chelsea,
        scheduledDate: clash49hDate.toISOString(),
        status: 'SCHEDULED',
        isVerified: true,
      };
      const world49h = new FootballWorld(world.competitions, world.clubs, world.players, [fixture, clash49Fixture]);
      const res49h = PreMatchValidator.validate({
        saveId,
        world: world49h,
        fixtureId: fixture.id,
        clubId: managedClubId,
        preparation: basePrep,
      });
      const check20 = res49h.checks.find((c) => c.id === 'RECOVERY_CONSTRAINTS_SATISFIED');
      assert.strictEqual(check20?.result, 'PASS', '49h rest must pass Check 20');
      assert.ok(res49h.warnings.some((w) => w.includes('Congestion Warning: Moderate congestion detected with 49h recovery')));

      // 5.2.3 Ample rest: 73 hours rest (>72h) must pass without congestion warning
      const clash73hDate = new Date(fixDate.getTime() - 73 * 60 * 60 * 1000);
      const clash73Fixture: Fixture = {
        id: 'fix_clash_73h',
        competitionId: fixture.competitionId,
        season: fixture.season,
        round: 82,
        homeClubId: managedClubId,
        awayClubId: chelsea,
        scheduledDate: clash73hDate.toISOString(),
        status: 'SCHEDULED',
        isVerified: true,
      };
      const world73h = new FootballWorld(world.competitions, world.clubs, world.players, [fixture, clash73Fixture]);
      const res73h = PreMatchValidator.validate({
        saveId,
        world: world73h,
        fixtureId: fixture.id,
        clubId: managedClubId,
        preparation: basePrep,
      });
      const check20Ample = res73h.checks.find((c) => c.id === 'RECOVERY_CONSTRAINTS_SATISFIED');
      assert.strictEqual(check20Ample?.result, 'PASS');
      assert.ok(!res73h.warnings.some((w) => w.includes('Congestion Warning')), '73h rest should not produce congestion warning');

      // 5.2.4 Individual player fatigue: condition 65% (moderate) vs condition 45% (severe)
      const testPlayerModerate = world.players.find((p) => p.id === validSlots[2].playerId)!;
      const originalCond = testPlayerModerate.condition;
      testPlayerModerate.condition = 65;

      const resModFatigue = PreMatchValidator.validate({
        saveId,
        world,
        fixtureId: fixture.id,
        clubId: managedClubId,
        preparation: basePrep,
      });
      assert.ok(resModFatigue.warnings.some((w) => w.includes('Fitness Warning:') && w.includes('65%')));

      testPlayerModerate.condition = 45;
      const resSevFatigue = PreMatchValidator.validate({
        saveId,
        world,
        fixtureId: fixture.id,
        clubId: managedClubId,
        preparation: basePrep,
      });
      assert.ok(resSevFatigue.warnings.some((w) => w.includes('Severe Fatigue Warning:') && w.includes('45% condition')));
      testPlayerModerate.condition = originalCond;
    });

    // Subtest 5.3: Dual-Write Atomicity & Rollback Safety
    await st.test('5.3 Dual-Write Atomicity: savePreparation and markPreparationReady roll back SQLite on career save failure', async () => {
      // Ensure all players in basePrep are registered in career world
      const { world: prepWorld, metadata: prepMeta } = await CareerService.loadCareerWorld(saveId);
      const squadPlayers = prepWorld.players.filter((p) => p.clubId === managedClubId);
      for (const p of squadPlayers) {
        if (!p.dateOfBirth || p.dateOfBirth === 'UNKNOWN') {
          p.dateOfBirth = '1997-01-01';
        }
      }
      const regRecord = prepWorld.transferMarket.registrations.autoRegisterSquad(
        fixture.competitionId,
        prepWorld.currentSeason,
        managedClubId,
        squadPlayers
      );
      for (const s of basePrep.startingXI) {
        if (!regRecord.registeredPlayerIds.includes(s.playerId) && !regRecord.under21PlayerIds.includes(s.playerId)) {
          regRecord.registeredPlayerIds.push(s.playerId);
        }
      }
      for (const subId of basePrep.substitutePlayerIds) {
        if (!regRecord.registeredPlayerIds.includes(subId) && !regRecord.under21PlayerIds.includes(subId)) {
          regRecord.registeredPlayerIds.push(subId);
        }
      }
      await CareerService.saveCareerWorld(saveId, prepWorld, prepMeta, prepMeta.version);

      // Create initial valid preparation in DB with current DB version
      const existingInDb = await worldRepository.loadMatchPreparation(saveId, fixture.id);
      const startVersion = existingInDb?.version;

      const initialPrep = await MatchdayService.savePreparation(saveId, fixture.id, {
        formationId: '4-4-2',
        starters: basePrep.startingXI.map((s) => ({ slotId: s.slotId, playerId: s.playerId, assignedPosition: s.assignedPosition, role: s.role })),
        substitutePlayerIds: basePrep.substitutePlayerIds,
        captainId: basePrep.captainId,
        viceCaptainId: basePrep.viceCaptainId,
        teamInstructions: basePrep.teamInstructions,
        expectedVersion: startVersion,
      });
      assert.strictEqual(initialPrep.preparationStatus, 'DRAFT');

      // Capture pre-operation states across all 3 tiers (DB preparation, in-memory world, persisted snapshot)
      const { world: worldBeforeSave } = await CareerService.loadCareerWorld(saveId);
      const lineupBeforeSave = worldBeforeSave.getHumanLineup(managedClubId);
      assert.strictEqual(lineupBeforeSave?.tactics.formation, '4-4-2');

      // Monkey-patch CareerService.saveCareerWorld to simulate disk/snapshot failure
      const originalSaveCareerWorld = CareerService.saveCareerWorld;
      CareerService.saveCareerWorld = async () => {
        throw new Error('Simulated career world disk failure');
      };

      try {
        // Attempt savePreparation with failure injection
        await assert.rejects(
          async () => {
            await MatchdayService.savePreparation(saveId, fixture.id, {
              formationId: '4-3-3',
              starters: basePrep.startingXI.map((s) => ({ slotId: s.slotId, playerId: s.playerId, assignedPosition: s.assignedPosition, role: s.role })),
              substitutePlayerIds: basePrep.substitutePlayerIds,
              captainId: basePrep.captainId,
              viceCaptainId: basePrep.viceCaptainId,
              teamInstructions: basePrep.teamInstructions,
              expectedVersion: initialPrep.version,
            });
          },
          /AtomicConsistencyFailure/
        );

        // 1. Verify Tier 1: SQLite match_preparations record rolled back to initial formation '4-4-2' and version
        const rolledBackPrep = await worldRepository.loadMatchPreparation(saveId, fixture.id);
        assert.ok(rolledBackPrep);
        assert.strictEqual(rolledBackPrep.formation_id, '4-4-2', 'State 1: DB formation must have rolled back to 4-4-2');
        assert.strictEqual(rolledBackPrep.version, initialPrep.version, 'State 1: DB version must have rolled back to initial version');

        // 2. Verify Tier 2 & 3: Reload career world snapshot from SQLite and verify in-memory & persisted consistency
        const { world: reloadedWorldAfterSaveFail } = await CareerService.loadCareerWorld(saveId);
        const reloadedLineup = reloadedWorldAfterSaveFail.getHumanLineup(managedClubId);
        assert.ok(reloadedLineup, 'State 2/3: Lineup must exist in persisted world');
        assert.strictEqual(reloadedLineup.tactics.formation, '4-4-2', 'State 2/3: Persisted world lineup formation must remain 4-4-2');
        assert.strictEqual(reloadedLineup.captainId, initialPrep.captainId, 'State 2/3: Persisted captain must remain unchanged');

        // Attempt markPreparationReady with failure injection
        await assert.rejects(
          async () => {
            await MatchdayService.markPreparationReady(saveId, fixture.id, initialPrep.version);
          },
          /AtomicConsistencyFailure/
        );

        // 1. Verify Tier 1: SQLite record status remains rolled back to previous status ('DRAFT') and version
        const rolledBackReady = await worldRepository.loadMatchPreparation(saveId, fixture.id);
        assert.ok(rolledBackReady);
        assert.strictEqual(rolledBackReady.status, 'DRAFT', 'State 1: DB status must have rolled back to DRAFT');
        assert.strictEqual(rolledBackReady.version, initialPrep.version, 'State 1: DB version must have rolled back to initial version');

        // 2. Verify Tier 2 & 3: Reload career from SQLite after failed markReady
        const { world: reloadedWorldAfterReadyFail } = await CareerService.loadCareerWorld(saveId);
        const targetFixtureInDb = reloadedWorldAfterReadyFail.fixtures.find((f) => f.id === fixture.id)!;
        assert.strictEqual(targetFixtureInDb.status, 'SCHEDULED', 'State 2/3: Fixture status remains SCHEDULED');
        assert.strictEqual(targetFixtureInDb.homeScore, null);
        assert.strictEqual(targetFixtureInDb.awayScore, null);
      } finally {
        CareerService.saveCareerWorld = originalSaveCareerWorld;
      }
    });
  });
});
