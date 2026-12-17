import test from 'node:test';
import assert from 'node:assert';
import { CareerService } from '../src/server/services/career.service.ts';
import { SquadService } from '../src/server/services/squad.service.ts';
import { TacticsService } from '../src/server/services/tactics.service.ts';

test('Phase 5.3 Test Suite: Squad Management, Player Profiles, Tactics Pitch & Lineup Validation', async (t) => {
  let saveId: string;
  let testClubId = '11'; // Arsenal FC (ID: '11')

  // Create a clean career save for testing
  const career = await CareerService.createCareer({
    managerName: 'Mikel Arteta Test',
    nationality: 'Spain',
    tacticalPhilosophy: 'GEGENPRESS',
    clubId: testClubId,
  });
  saveId = career.saveId;

  // Load initial squad overview to obtain registered players
  const initialOverview = await SquadService.getSquadOverview(saveId);
  let squadPlayerIds: string[] = initialOverview.players.map((p) => p.id);
  const initialGk = initialOverview.players.find((p) => p.primaryPosition === 'GK' && p.isRegistered) || initialOverview.players.find((p) => p.primaryPosition === 'GK');
  let goalkeeperId: string = initialGk ? initialGk.id : '';
  let outfieldPlayerIds: string[] = initialOverview.players.filter((p) => p.primaryPosition !== 'GK' && p.isRegistered).map((p) => p.id);

  await t.test('1. SquadService.getSquadOverview: retrieves real squad with accurate counts and condition', async () => {
    const overview = await SquadService.getSquadOverview(saveId);

    assert.ok(overview, 'Squad overview must not be null');
    assert.strictEqual(overview.club.id, testClubId);
    assert.ok(overview.summary.totalPlayers >= 15, `Expected 15+ players in Arsenal squad, got ${overview.summary.totalPlayers}`);
    assert.ok(overview.summary.goalkeepers >= 1, 'Squad must have at least 1 goalkeeper');
    assert.ok(overview.summary.defenders >= 3, 'Squad must have defenders');
    assert.ok(overview.summary.midfielders >= 3, 'Squad must have midfielders');
    assert.ok(overview.summary.forwards >= 2, 'Squad must have forwards');
    assert.ok(overview.summary.averageCondition >= 50 && overview.summary.averageCondition <= 100, 'Average condition in valid range');
    assert.ok(overview.summary.totalWageBillWeekly > 0, 'Total weekly wage bill must be positive');
    assert.ok(overview.summary.seniorRegisteredCount > 0, 'Must have senior registered count');
    assert.ok(overview.summary.youthExemptCount > 0, 'Must have youth exempt count');

    squadPlayerIds = overview.players.map((p) => p.id);

    const gk = overview.players.find((p) => p.primaryPosition === 'GK' && p.isRegistered) || overview.players.find((p) => p.primaryPosition === 'GK');
    assert.ok(gk, 'Must find a goalkeeper');
    goalkeeperId = gk.id;

    const registeredOutfield = overview.players.filter((p) => p.primaryPosition !== 'GK' && p.isRegistered);
    assert.ok(registeredOutfield.length >= 10, 'Must have at least 10 registered outfield players');
    outfieldPlayerIds = registeredOutfield.map((p) => p.id);
  });

  await t.test('2. SquadService.getPlayerProfile: retrieves granular attributes and contract details', async () => {
    const targetPlayerId = squadPlayerIds[0];
    const profile = await SquadService.getPlayerProfile(saveId, targetPlayerId);

    assert.ok(profile, 'Player profile must not be null');
    assert.strictEqual(profile.id, targetPlayerId);
    assert.ok(profile.name, 'Player must have a name');
    assert.ok(profile.age !== null && profile.age >= 16 && profile.age <= 45, `Player age must be realistic, got ${profile.age}`);
    assert.ok(profile.overallRating >= 40 && profile.overallRating <= 99, 'Rating in 1-100 bounds');
    assert.ok(profile.potentialRating >= profile.overallRating, 'Potential must be >= overall rating');

    // Verify 1-100 attribute categories
    assert.ok(Object.keys(profile.attributes.technical).length >= 14, 'Must have 14+ technical attributes');
    assert.ok(Object.keys(profile.attributes.mental).length >= 12, 'Must have 12+ mental attributes');
    assert.ok(Object.keys(profile.attributes.physical).length >= 7, 'Must have 7+ physical attributes');
    assert.ok(Object.keys(profile.attributes.goalkeeping).length >= 5, 'Must have 5+ goalkeeping attributes');
    assert.ok(Object.keys(profile.attributes.coachAssessment).length >= 5, 'Must have coach personality traits');

    // Contract info
    assert.ok(profile.contract.wageWeeklyEur > 0, 'Weekly wage must be positive');
    assert.ok(profile.contract.endDate, 'Contract end date must be present');

    // Provenance disaggregation
    assert.ok(profile.provenance, 'Must have provenance breakdown');
    assert.ok(['VERIFIED_REAL_WORLD', 'UNVERIFIED'].includes(profile.provenance.bioStatus));
    assert.ok(['HISTORICAL_BASELINE', 'CUSTOM_DATAPACK', 'SIMULATION_TRANSFER'].includes(profile.provenance.affiliationProvenance));
  });

  await t.test('3. SquadService: error handling on non-existent save and player', async () => {
    await assert.rejects(async () => {
      await SquadService.getSquadOverview('non_existent_save_9999');
    }, /not found/);

    await assert.rejects(async () => {
      await SquadService.getPlayerProfile(saveId, 'non_existent_player_9999');
    }, /not found/);
  });

  await t.test('4. TacticsService.getTactics: retrieves default lineup, formation, slots, and captain', async () => {
    const tactics = await TacticsService.getTactics(saveId);

    assert.ok(tactics, 'Tactics data must not be null');
    assert.strictEqual(tactics.starters.length, 11, 'Must have exactly 11 starters');
    assert.ok(tactics.substitutes.length >= 5, 'Must have substitutes on the bench');
    assert.ok(tactics.captainId, 'Captain ID must be assigned');
    assert.ok(tactics.formationSlots.length === 11, 'Must provide 11 formation slots');

    // Confirm Goalkeeper exists among starters
    const hasGk = tactics.starters.some((p) => p.assignedPosition === 'GK');
    assert.strictEqual(hasGk, true, 'Default lineup must have a Goalkeeper slot');
  });

  await t.test('5. TacticsService.updateTactics: changes formation to 4-2-3-1 and updates mentality', async () => {
    const updated = await TacticsService.updateTactics(saveId, {
      formation: '4-2-3-1',
      mentality: 'ATTACKING',
      pressingIntensity: 'HIGH',
      tempo: 'FAST',
    });

    assert.strictEqual(updated.formation, '4-2-3-1');
    assert.strictEqual(updated.tactics.formation, '4-2-3-1');
    assert.strictEqual(updated.tactics.mentality, 'ATTACKING');
    assert.strictEqual(updated.tactics.pressingIntensity, 'HIGH');
    assert.strictEqual(updated.tactics.tempo, 'FAST');
    assert.strictEqual(updated.starters.length, 11, 'Must maintain 11 starters after formation shift');
  });

  await t.test('6. TacticsService.updateLineup: successfully validates and saves custom starting XI', async () => {
    const starters11 = [goalkeeperId, ...outfieldPlayerIds.slice(0, 10)];
    const subs7 = outfieldPlayerIds.slice(10, 17);

    const updated = await TacticsService.updateLineup(saveId, {
      formation: '4-3-3',
      starters: starters11,
      substitutes: subs7,
      captainId: starters11[0],
      roles: { [starters11[0]]: 'Sweeper Keeper' },
    });

    assert.strictEqual(updated.formation, '4-3-3');
    assert.strictEqual(updated.starters.length, 11);
    assert.strictEqual(updated.starters[0].id, goalkeeperId);
    assert.strictEqual(updated.captainId, goalkeeperId);
  });

  await t.test('7. Lineup Validation: rejects duplicate player in starting XI', async () => {
    const invalidStarters = [goalkeeperId, goalkeeperId, ...outfieldPlayerIds.slice(0, 9)];

    await assert.rejects(async () => {
      await TacticsService.updateLineup(saveId, {
        formation: '4-3-3',
        starters: invalidStarters,
        substitutes: [],
      });
    }, /DuplicatePlayer/);
  });

  await t.test('8. Lineup Validation: rejects player present in both starters and substitutes', async () => {
    const starters11 = [goalkeeperId, ...outfieldPlayerIds.slice(0, 10)];
    const duplicateSubs = [starters11[1]]; // Outfield player duplicated on bench

    await assert.rejects(async () => {
      await TacticsService.updateLineup(saveId, {
        formation: '4-3-3',
        starters: starters11,
        substitutes: duplicateSubs,
      });
    }, /DuplicatePlayer/);
  });

  await t.test('9. Lineup Validation: rejects starting XI without a Goalkeeper', async () => {
    // 11 outfield players, no GK
    const noGkStarters = outfieldPlayerIds.slice(0, 11);

    await assert.rejects(async () => {
      await TacticsService.updateLineup(saveId, {
        formation: '4-3-3',
        starters: noGkStarters,
        substitutes: [],
      });
    }, /at least one designated Goalkeeper/);
  });

  await t.test('10. Lineup Validation: rejects injured player selection', async () => {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);

    // Mark an eligible registered outfield player as injured
    const injuredPlayerId = outfieldPlayerIds[0];
    const injuredPlayer = world.players.find((p) => p.id === injuredPlayerId);
    assert.ok(injuredPlayer, 'Must find player to injure');
    injuredPlayer.isInjured = true;
    injuredPlayer.injuryDaysRemaining = 14;
    injuredPlayer.injuryDescription = 'Hamstring Strain';

    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    // Attempt to select the injured player
    const otherOutfield = outfieldPlayerIds.filter((id) => id !== injuredPlayer.id);
    const startersWithInjured = [goalkeeperId, injuredPlayer.id, ...otherOutfield.slice(0, 9)];

    await assert.rejects(async () => {
      await TacticsService.updateLineup(saveId, {
        formation: '4-3-3',
        starters: startersWithInjured,
        substitutes: [],
      });
    }, /Cannot select injured player/);

    // Reset injury
    injuredPlayer.isInjured = false;
    injuredPlayer.injuryDaysRemaining = 0;
    await CareerService.saveCareerWorld(saveId, world, metadata);
  });

  await t.test('11. Lineup Validation: rejects suspended player selection', async () => {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);

    const suspendedPlayerId = outfieldPlayerIds[1];
    const suspendedPlayer = world.players.find((p) => p.id === suspendedPlayerId);
    assert.ok(suspendedPlayer, 'Must find player to suspend');
    suspendedPlayer.isSuspended = true;
    suspendedPlayer.suspensionMatchesRemaining = 2;

    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    const otherOutfield = outfieldPlayerIds.filter((id) => id !== suspendedPlayer.id);
    const startersWithSuspended = [goalkeeperId, suspendedPlayer.id, ...otherOutfield.slice(0, 9)];

    await assert.rejects(async () => {
      await TacticsService.updateLineup(saveId, {
        formation: '4-3-3',
        starters: startersWithSuspended,
        substitutes: [],
      });
    }, /Cannot select suspended player/);

    // Reset suspension
    suspendedPlayer.isSuspended = false;
    suspendedPlayer.suspensionMatchesRemaining = 0;
    await CareerService.saveCareerWorld(saveId, world, metadata);
  });

  await t.test('12. Lineup Validation: rejects player belonging to another club', async () => {
    const { world } = await CareerService.loadCareerWorld(saveId);
    const foreignPlayer = world.players.find((p) => p.clubId && p.clubId !== testClubId);
    assert.ok(foreignPlayer, 'Must find foreign player');

    const startersWithForeign = [foreignPlayer.id, goalkeeperId, ...outfieldPlayerIds.slice(0, 9)];

    await assert.rejects(async () => {
      await TacticsService.updateLineup(saveId, {
        formation: '4-3-3',
        starters: startersWithForeign,
        substitutes: [],
      });
    }, /does not belong to your club/);
  });

  await t.test('13. Concurrency Protection: rejects update with version mismatch', async () => {
    const { version } = await CareerService.loadCareerWorld(saveId);
    const outdatedVersion = Number(version) - 5;

    await assert.rejects(async () => {
      await TacticsService.updateTactics(saveId, {
        formation: '3-4-3',
        expectedVersion: outdatedVersion,
      });
    }, /ConcurrencyConflict/);
  });

  await t.test('14. Persistence: saves and restores custom lineup, formation, and captain across save reloads', async () => {
    const starters11 = [goalkeeperId, ...outfieldPlayerIds.slice(0, 10)];
    const subs7 = outfieldPlayerIds.slice(10, 17);

    // Update to 3-5-2 with specific captain and role
    await TacticsService.updateLineup(saveId, {
      formation: '3-5-2',
      starters: starters11,
      substitutes: subs7,
      captainId: starters11[1],
      roles: { [starters11[0]]: 'Sweeper Keeper', [starters11[1]]: 'Ball Playing Defender' },
      tactics: {
        formation: '3-5-2',
        mentality: 'VERY_ATTACKING',
        pressingIntensity: 'HIGH',
      },
    });

    // Re-load world from scratch
    const reloaded = await TacticsService.getTactics(saveId);

    assert.strictEqual(reloaded.formation, '3-5-2');
    assert.strictEqual(reloaded.captainId, starters11[1]);
    assert.strictEqual(reloaded.tactics.mentality, 'VERY_ATTACKING');
    assert.strictEqual(reloaded.starters.length, 11);
    assert.strictEqual(reloaded.starters[0].id, goalkeeperId);
    assert.strictEqual(reloaded.roles[starters11[1]], 'Ball Playing Defender');
  });

  await t.test('15. Human Lineup Protection: AI manager never overwrites human lineup on advanceDay', async () => {
    const initialTactics = await TacticsService.getTactics(saveId);
    const starterIdsBefore = initialTactics.starters.map((p) => p.id);

    // Advance day
    await CareerService.advanceCareerDay(saveId);

    // Re-verify lineup
    const tacticsAfter = await TacticsService.getTactics(saveId);
    const starterIdsAfter = tacticsAfter.starters.map((p) => p.id);

    assert.deepStrictEqual(starterIdsAfter, starterIdsBefore, 'Starters must be identical after advanceDay');
    assert.strictEqual(tacticsAfter.formation, initialTactics.formation, 'Formation must remain intact');
    assert.strictEqual(tacticsAfter.captainId, initialTactics.captainId, 'Captain must remain intact');
  });

  await t.test('16. Lineup Validation: rejects unregistered player outside 25-man squad list', async () => {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const club = world.clubs.find((c) => c.id === testClubId)!;
    const reg = world.transferMarket.registrations.getRegistration(club.competitionId, world.currentSeason, testClubId);
    assert.ok(reg, 'Club registration must exist');

    // Pick a senior player currently on the registered list (> 21 years old)
    const targetPlayerId = reg.registeredPlayerIds[0];
    const targetPlayer = world.players.find((p) => p.id === targetPlayerId)!;
    assert.ok(targetPlayer, 'Must find registered senior player');

    // Temporarily unregister this senior player by removing from registeredPlayerIds
    reg.registeredPlayerIds = reg.registeredPlayerIds.filter((id) => id !== targetPlayerId);
    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    // Verify player is now marked ineligible by squad overview
    const updatedOverview = await SquadService.getSquadOverview(saveId);
    const unreg = updatedOverview.players.find((p) => p.id === targetPlayerId);
    assert.ok(unreg && !unreg.isRegistered, 'Player must be unregistered in overview');

    // Attempt to select the unregistered player in Starting XI
    const otherOutfield = outfieldPlayerIds.filter((id) => id !== targetPlayerId);
    const startersWithUnregistered = [targetPlayerId, goalkeeperId, ...otherOutfield.slice(0, 9)];

    await assert.rejects(async () => {
      await TacticsService.updateLineup(saveId, {
        formation: '4-3-3',
        starters: startersWithUnregistered,
        substitutes: [],
      });
    }, /not registered for competition/);

    // Restore registration
    reg.registeredPlayerIds.push(targetPlayerId);
    await CareerService.saveCareerWorld(saveId, world, metadata);
  });

  await t.test('17. Lineup Validation: rejects player with unknown DOB due to AGE_VERIFICATION_REQUIRED', async () => {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);

    // Pick a player and set their birthDate to 'UNKNOWN'
    const targetPlayer = world.players.find((p) => p.clubId === testClubId && p.id !== goalkeeperId)!;
    const originalDob = (targetPlayer as any).birthDate;
    (targetPlayer as any).birthDate = 'UNKNOWN';
    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    // Verify overview tags them with AGE_VERIFICATION_REQUIRED
    const overview = await SquadService.getSquadOverview(saveId);
    const unverifiedPlayer = overview.players.find((p) => p.id === targetPlayer.id)!;
    assert.strictEqual(unverifiedPlayer.registrationCategory, 'AGE_VERIFICATION_REQUIRED');
    assert.strictEqual(unverifiedPlayer.age, null);
    assert.strictEqual(unverifiedPlayer.isRegistered, false);
    assert.ok(overview.summary.unverifiedCount >= 1);

    // Attempt to select them in lineup must be rejected
    const otherOutfield = outfieldPlayerIds.filter((id) => id !== targetPlayer.id);
    const startersWithUnverified = [targetPlayer.id, goalkeeperId, ...otherOutfield.slice(0, 9)];

    await assert.rejects(async () => {
      await TacticsService.updateLineup(saveId, {
        formation: '4-3-3',
        starters: startersWithUnverified,
        substitutes: [],
      });
    }, /AGE_VERIFICATION_REQUIRED|not registered/);

    // Restore original birth date
    (targetPlayer as any).birthDate = originalDob;
    await CareerService.saveCareerWorld(saveId, world, metadata);
  });
});
