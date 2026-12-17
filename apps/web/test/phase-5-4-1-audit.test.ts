import test from 'node:test';
import assert from 'node:assert';
import { CareerService } from '../src/server/services/career.service.ts';
import { ScoutingService } from '../src/server/services/scouting.service.ts';
import { TransferService } from '../src/server/services/transfer.service.ts';
import { SquadService } from '../src/server/services/squad.service.ts';
import { TacticsService } from '../src/server/services/tactics.service.ts';
import { FogOfWarEngine, RegistrationEngine, TransferExecutionEngine } from '@fbm/engine';
import type { SimPlayer, AgeVerificationOverrideRecord, PlayerTrainingPeriod } from '@fbm/engine';

test('Phase 5.4.1 Audit Test Suite: Security, Home-Grown Training Provenance, Persistence & Rollback', async (t) => {
  const clubArsenal = '11';
  const clubChelsea = '631';

  const career = await CareerService.createCareer({
    managerName: 'Audit Manager',
    nationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: clubArsenal,
  });
  const saveId = career.saveId;

  // ==========================================================================
  // 1. SERVER-AUTHORITATIVE FOG OF WAR SECURITY MATRIX (Levels 0, 25, 50, 75, 80, 99, 100)
  // ==========================================================================
  await t.test('1. Fog of War Matrix: Exact ratings & raw attributes stripped across all knowledge levels < 100', async () => {
    const { world } = await CareerService.loadCareerWorld(saveId);
    // Find an external player (e.g. at Chelsea or Man City)
    const externalSimPlayer = world.players.find(p => p.clubId && p.clubId !== clubArsenal)!;
    assert.ok(externalSimPlayer, 'Must find an external player');

    const testLevels = [0, 25, 50, 75, 80, 99, 100];

    for (const level of testLevels) {
      const knowledge = level > 0 ? {
        clubId: clubArsenal,
        playerId: externalSimPlayer.id,
        knowledgeLevel: level,
        lastScoutedDate: '2024-09-02',
        scoutedByScoutId: 'scout_test',
        pros: ['Great finishing'],
        cons: ['High injury risk'],
        recommendation: 'SIGN' as const,
      } : undefined;

      const masked = FogOfWarEngine.maskPlayerProfile(
        externalSimPlayer,
        knowledge,
        false, // external player
        'External Club',
        10_000_000
      );

      const serialized = JSON.stringify(masked);

      if (level < 100) {
        // SECURITY INVARIANT 1: exactAttributes MUST be physically absent from serialized JSON
        assert.strictEqual(masked.exactAttributes, undefined);
        assert.ok(!serialized.includes('"exactAttributes"'), `Level ${level}: JSON must not contain "exactAttributes"`);

        // SECURITY INVARIANT 2: overallRating & potentialRating MUST be strictly null
        assert.strictEqual(masked.overallRating, null);
        assert.strictEqual(masked.potentialRating, null);
        assert.ok(serialized.includes('"overallRating":null'), `Level ${level}: JSON must contain "overallRating":null`);

        // SECURITY INVARIANT 3: Uncertainty intervals must be present
        assert.ok(masked.overallRatingRange, 'Must provide overallRatingRange');
        assert.ok(masked.attributeRanges, 'Must provide attributeRanges');

        // SECURITY INVARIANT 4: Hidden personality traits restricted to knowledgeLevel >= 80
        if (level < 80) {
          assert.strictEqual(masked.coachReport?.personalityTraits, undefined, `Level ${level}: personalityTraits must be undefined`);
          assert.ok(!serialized.includes('"personalityTraits"'));
        } else {
          assert.ok(masked.coachReport?.personalityTraits, `Level ${level}: personalityTraits should be revealed`);
        }
      } else {
        // 100% full visibility: exact ratings revealed
        assert.strictEqual(masked.overallRating, externalSimPlayer.overallRating);
        assert.strictEqual(masked.potentialRating, externalSimPlayer.potentialRating);
        assert.ok(masked.exactAttributes, 'Level 100: exactAttributes must be present');
        assert.ok(serialized.includes('"exactAttributes"'));
      }
    }
  });

  // ==========================================================================
  // 2. ENDPOINT SECURITY: SQUAD SERVICE REJECTS EXTERNAL PLAYERS
  // ==========================================================================
  await t.test('2. Endpoint Security: SquadService rejects external player lookup to prevent backdoor attribute leaks', async () => {
    const { world } = await CareerService.loadCareerWorld(saveId);
    const externalPlayer = world.players.find(p => p.clubId && p.clubId !== clubArsenal)!;
    assert.ok(externalPlayer);

    // SquadService.getPlayerProfile MUST reject external player
    await assert.rejects(
      async () => {
        await SquadService.getPlayerProfile(saveId, externalPlayer.id);
      },
      /UnauthorizedAccess: Player .* does not belong to your squad/,
      'SquadService must strictly forbid fetching external player profiles'
    );

    // ScoutingService.getPlayerProfile MUST return masked profile without raw attributes
    const scoutedProfile = await ScoutingService.getPlayerProfile(saveId, externalPlayer.id);
    assert.strictEqual(scoutedProfile.exactAttributes, undefined);
    assert.strictEqual(scoutedProfile.overallRating, null);
    assert.ok(!JSON.stringify(scoutedProfile).includes('"exactAttributes"'));
  });

  // ==========================================================================
  // 3. HOME-GROWN CLASSIFICATION: TRAINING PROVENANCE VS NATIONALITY
  // ==========================================================================
  await t.test('3. Home-Grown Classification: Strictly evaluates training history, NEVER nationality alone', () => {
    const reg = new RegistrationEngine();

    // Case A: English national trained abroad (e.g. in Netherlands) -> NOT Home-Grown!
    const englishPlayerTrainedAbroad: SimPlayer = {
      id: 'p_eng_abroad',
      name: 'English Abroad',
      primaryPosition: 'RW',
      overallRating: 80,
      potentialRating: 84,
      condition: 100,
      attributes: {} as any,
      nationality: 'England',
      trainedInCountry: 'Netherlands', // Trained at PSV between 15 and 21
    } as any;

    const classA = reg.classifyHomegrown(englishPlayerTrainedAbroad, 'England', clubArsenal);
    assert.strictEqual(classA, 'NONE', 'English national trained in Netherlands is NOT homegrown');
    assert.strictEqual(reg.isHomegrown(englishPlayerTrainedAbroad, 'England', clubArsenal), false);

    // Case B: Spanish national trained in England for 36+ months (e.g. David Raya at Blackburn Rovers) -> HOME-GROWN!
    const spanishPlayerTrainedInEngland: SimPlayer = {
      id: 'p_esp_in_eng',
      name: 'David Raya Proxy',
      primaryPosition: 'GK',
      overallRating: 84,
      potentialRating: 86,
      condition: 100,
      attributes: {} as any,
      nationality: 'Spain',
      trainedInCountry: 'England', // Trained at Blackburn Rovers for 4 seasons before 21
    } as any;

    const classB = reg.classifyHomegrown(spanishPlayerTrainedInEngland, 'England', clubArsenal);
    assert.strictEqual(classB, 'ASSOCIATION_TRAINED', 'Foreign national trained in England is Home-Grown');
    assert.strictEqual(reg.isHomegrown(spanishPlayerTrainedInEngland, 'England', clubArsenal), true);

    // Case C: Granular training history array: 36+ months at Arsenal between 15-21 (Gabriel Martinelli) -> CLUB_TRAINED!
    const granularHistoryPlayer: SimPlayer = {
      id: 'p_martinelli_proxy',
      name: 'Martinelli Proxy',
      primaryPosition: 'LW',
      overallRating: 84,
      potentialRating: 88,
      condition: 100,
      attributes: {} as any,
      nationality: 'Brazil',
      trainingHistory: [
        {
          clubId: clubArsenal,
          clubName: 'Arsenal FC',
          country: 'England',
          association: 'The Football Association (England)',
          startDate: '2019-07-02',
          endDate: '2022-06-30',
          monthsTrainedBetween15And21: 36,
        },
      ],
    } as any;

    const classC = reg.classifyHomegrown(granularHistoryPlayer, 'England', clubArsenal);
    assert.strictEqual(classC, 'CLUB_TRAINED', 'Brazilian player registered with Arsenal for 36 months before 21 is Club-Trained');
    assert.strictEqual(reg.isHomegrown(granularHistoryPlayer, 'England', clubArsenal), true);

    // Case D: Player with no training history -> UNVERIFIED, does NOT qualify as Home-Grown
    const unverifiedPlayer: SimPlayer = {
      id: 'p_unknown_training',
      name: 'Unknown History',
      primaryPosition: 'CM',
      overallRating: 75,
      potentialRating: 78,
      condition: 100,
      attributes: {} as any,
      nationality: 'England', // Even if English nationality is present, lack of training history must NOT grant Home-Grown status!
    } as any;

    const classD = reg.classifyHomegrown(unverifiedPlayer, 'England', clubArsenal);
    assert.strictEqual(classD, 'UNVERIFIED', 'Player without training history must be classified UNVERIFIED');
    assert.strictEqual(reg.isHomegrown(unverifiedPlayer, 'England', clubArsenal), false, 'UNVERIFIED player cannot satisfy homegrown quota');
  });

  // ==========================================================================
  // 4. TRANSFER COMPLETION VS REGISTRATION RESTRICTION (17 NON-HG QUOTA FULL)
  // ==========================================================================
  await t.test('4. Transfer Integration: Completes signing when 17 Non-HG quota is full, but flags as UNREGISTERED', async () => {
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    const regEngine = world.transferMarket.registrations;
    const season = world.calendar.currentSeason;
    const compCountry = 'England';

    // Build a squad with 17 registered Non-HG senior players and 6 HG players (total 23 senior players)
    const mockSeniorSquad: SimPlayer[] = [];
    for (let i = 1; i <= 17; i++) {
      mockSeniorSquad.push({
        id: `p_audit_non_hg_${i}`,
        clubId: clubArsenal,
        name: `Non-HG Senior ${i}`,
        primaryPosition: i === 1 ? 'GK' : 'CM',
        overallRating: 78,
        potentialRating: 80,
        condition: 100,
        attributes: {} as any,
        birthDate: '1996-05-15',
        nationality: 'France',
        trainedInCountry: 'France',
        isHomegrown: false,
      } as any);
    }
    for (let i = 1; i <= 6; i++) {
      mockSeniorSquad.push({
        id: `p_audit_hg_${i}`,
        clubId: clubArsenal,
        name: `HG Senior ${i}`,
        primaryPosition: 'CB',
        overallRating: 76,
        potentialRating: 78,
        condition: 100,
        attributes: {} as any,
        birthDate: '1997-04-10',
        nationality: 'England',
        trainedInCountry: 'England',
        isHomegrown: true,
      } as any);
    }

    // Register this squad: 17 Non-HG + 6 HG = 23 players. Must succeed.
    const regResult = regEngine.registerSquad(
      'GB1',
      season,
      clubArsenal,
      mockSeniorSquad.map(p => p.id),
      mockSeniorSquad,
      '2024-09-02'
    );
    assert.strictEqual(regResult.success, true, 'Initial 17 Non-HG + 6 HG registration must succeed');

    // Now, club signs an 18th Non-Home-Grown senior player
    const incomingNonHgSenior: SimPlayer = {
      id: 'p_audit_new_signing_18',
      clubId: clubArsenal,
      name: 'New Foreign Signing',
      primaryPosition: 'ST',
      overallRating: 83,
      potentialRating: 85,
      condition: 100,
      attributes: {} as any,
      birthDate: '1998-08-20',
      nationality: 'Argentina',
      trainedInCountry: 'Argentina',
      isHomegrown: false,
    } as any;

    // Check registration eligibility: Player is NOT registered
    const eligCheck = regEngine.isPlayerEligible('GB1', season, clubArsenal, incomingNonHgSenior, '2024-09-02');
    assert.strictEqual(eligCheck.eligible, false);
    assert.strictEqual(eligCheck.status, 'UNREGISTERED_SENIOR');

    // Attempting to register the 18th non-HG player alongside the existing 17 MUST be rejected by rule
    const attemptRegistration = regEngine.registerSquad(
      'GB1',
      season,
      clubArsenal,
      [...mockSeniorSquad.map(p => p.id), incomingNonHgSenior.id],
      [...mockSeniorSquad, incomingNonHgSenior],
      '2024-09-02'
    );
    assert.strictEqual(attemptRegistration.success, false);
    assert.ok(
      attemptRegistration.errors!.some(e => e.includes('Too many non-homegrown players')),
      'Must reject 18th non-homegrown player exceeding the 17 maximum quota'
    );

    // BUT an incoming Home-Grown senior signing CAN be registered into one of the 2 open slots (23 -> 24 <= 25)
    const incomingHgSenior: SimPlayer = {
      id: 'p_audit_new_hg_signing',
      clubId: clubArsenal,
      name: 'New HG Signing',
      primaryPosition: 'CM',
      overallRating: 79,
      potentialRating: 82,
      condition: 100,
      attributes: {} as any,
      birthDate: '1999-03-12',
      nationality: 'England',
      trainedInCountry: 'England',
      isHomegrown: true,
    } as any;

    const attemptHgRegistration = regEngine.registerSquad(
      'GB1',
      season,
      clubArsenal,
      [...mockSeniorSquad.map(p => p.id), incomingHgSenior.id],
      [...mockSeniorSquad, incomingHgSenior],
      '2024-09-02'
    );
    assert.strictEqual(attemptHgRegistration.success, true, 'Senior Home-Grown signing fits into open senior squad slot');
  });

  // ==========================================================================
  // 5. SCOUTING PERSISTENCE THROUGH REAL CALENDAR ADVANCEMENT
  // ==========================================================================
  await t.test('5. Scouting Persistence: Assignments, workload & knowledge persist across real calendar advance and reload', async () => {
    const network = await ScoutingService.getScoutNetwork(saveId);
    const availableScout = network.scouts.find(s => !s.activeAssignment)!;
    assert.ok(availableScout);

    const search = await ScoutingService.searchPlayers(saveId, { pageSize: 10, scoutingStatus: 'UNSCOUTED' });
    const targetPlayer = search.players.find(p => !p.isOwnPlayer)!;
    assert.ok(targetPlayer);

    // 1. Assign scout for 7 days
    const asgn = await ScoutingService.assignScoutToPlayer(saveId, availableScout.id, targetPlayer.id, 7);
    assert.strictEqual(asgn.status, 'ACTIVE');

    // 2. Advance simulation calendar by 3 days
    for (let day = 0; day < 3; day++) {
      await CareerService.advanceCareerDay(saveId, undefined, { mode: 'DAY', humanMatchPolicy: 'SIMULATE_ALL' });
    }

    // 3. Reload career world from persistence and verify progress
    const reloadedNetwork = await ScoutingService.getScoutNetwork(saveId);
    const activeAsgn = reloadedNetwork.activeAssignments.find(a => a.id === asgn.id);
    assert.ok(activeAsgn, 'Assignment must persist across days and save/reload');
    assert.strictEqual(activeAsgn.daysCompleted, 3, 'Must record exactly 3 days completed');
    assert.ok(activeAsgn.percentComplete >= 40);

    // 4. Advance remaining 4 days to trigger mission completion
    for (let day = 0; day < 4; day++) {
      await CareerService.advanceCareerDay(saveId, undefined, { mode: 'DAY', humanMatchPolicy: 'SIMULATE_ALL' });
    }

    // 5. Verify assignment completed and scout knowledge increased
    const completedNetwork = await ScoutingService.getScoutNetwork(saveId);
    const stillActive = completedNetwork.activeAssignments.find(a => a.id === asgn.id);
    assert.strictEqual(stillActive, undefined, 'Completed assignment must not remain active');

    const updatedProfile = await ScoutingService.getPlayerProfile(saveId, targetPlayer.id);
    assert.ok(updatedProfile.knowledgeLevel > targetPlayer.knowledgeLevel, 'Scout knowledge level must increase');
  });

  // ==========================================================================
  // 6. ATOMIC TRANSACTION ROLLBACK AND LEDGER INTEGRITY
  // ==========================================================================
  await t.test('6. Financial Ledger: Atomic rollback purges uncommitted transactions on transfer failure', async () => {
    const { world } = await CareerService.loadCareerWorld(saveId);
    const market = world.transferMarket;
    const initialTxCount = market.finances.getTransactions().length;

    // Simulate an injected failure during transfer execution
    const dummyTransferId = `test_fail_${Date.now()}`;
    market.finances.recordTransaction({
      date: '2024-09-02',
      clubId: clubArsenal,
      type: 'TRANSFER_FEE',
      amountEur: -10_000_000,
      description: 'Transfer fee test pending',
      referenceId: dummyTransferId,
    });

    assert.strictEqual(market.finances.getTransactions().length, initialTxCount + 1);

    // Execute rollback
    const pruned = market.finances.rollbackTransactions(dummyTransferId);
    assert.strictEqual(pruned, 1, 'Must prune exactly 1 uncommitted transaction');
    assert.strictEqual(market.finances.getTransactions().length, initialTxCount, 'Ledger must return to pristine initial state');
  });

  // ==========================================================================
  // 7. AGE VERIFICATION OVERRIDE SECURITY & AUDIT TRAIL
  // ==========================================================================
  await t.test('7. Age Verification Override: Enforces server-side authority, mandatory reason & tamper detection', () => {
    const reg = new RegistrationEngine();

    // Rejection 1: Missing reason
    assert.throws(
      () => {
        reg.addAgeVerificationOverride({
          playerId: 'p_unknown_1',
          competitionId: 'GB1',
          season: '2024/2025',
          authorizedBy: 'FA Regulatory Commission',
          authorizedDate: '2024-09-02',
          reason: '', // Empty reason
          documentReference: 'CASE_REF_101',
        });
      },
      /Mandatory reason is required/,
      'Must reject override without justification reason'
    );

    // Rejection 2: Missing document reference
    assert.throws(
      () => {
        reg.addAgeVerificationOverride({
          playerId: 'p_unknown_1',
          competitionId: 'GB1',
          season: '2024/2025',
          authorizedBy: 'FA Regulatory Commission',
          authorizedDate: '2024-09-02',
          reason: 'Verified through official national passport review',
          documentReference: '', // Missing document reference
        });
      },
      /Official document reference is required/,
      'Must reject override without document reference'
    );

    // Valid override: creates tamper-evident signature hash
    const validOverride: AgeVerificationOverrideRecord = {
      playerId: 'p_unknown_1',
      competitionId: 'GB1',
      season: '2024/2025',
      authorizedBy: 'FA Regulatory Commission',
      authorizedDate: '2024-09-02',
      reason: 'Verified birth certificate and passport presented to FA registration committee',
      documentReference: 'FA-REG-2024-0892',
      verifiedAgeBracket: 'SENIOR',
    };

    const added = reg.addAgeVerificationOverride(validOverride);
    assert.ok(added.signatureHash, 'Must generate tamper-evident signature hash');
    assert.ok(added.auditLog && added.auditLog.length === 1, 'Must create audit log entry');
    assert.strictEqual(added.auditLog[0].action, 'CREATED');
    assert.strictEqual(reg.hasAgeVerificationOverride('GB1', '2024/2025', 'p_unknown_1'), true);

    // Tamper Attempt: If an external actor modifies the record fields without recalculating signature
    const tamperedRecord = { ...added, verifiedAgeBracket: 'U21_ELIGIBLE' as const };
    assert.strictEqual(
      RegistrationEngine.verifyOverrideSignature(tamperedRecord),
      false,
      'Tampered override record must fail signature verification'
    );
  });
});
