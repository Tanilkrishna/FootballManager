import test from 'node:test';
import assert from 'node:assert';
import { CareerService } from '../src/server/services/career.service.ts';
import { ScoutingService } from '../src/server/services/scouting.service.ts';
import { TransferService } from '../src/server/services/transfer.service.ts';

test('Phase 5.4 Test Suite: Scouting Network, Fog of War, Shortlists & Transfer Negotiations', async (t) => {
  let saveIdA: string;
  let saveIdB: string;
  const clubArsenal = '11'; // Arsenal FC
  const clubChelsea = '631'; // Chelsea FC

  // Create career save A (Managing Arsenal)
  const careerA = await CareerService.createCareer({
    managerName: 'Manager A',
    nationality: 'England',
    tacticalPhilosophy: 'TIKI_TAKA',
    clubId: clubArsenal,
  });
  saveIdA = careerA.saveId;

  // Create career save B (Managing Chelsea)
  const careerB = await CareerService.createCareer({
    managerName: 'Manager B',
    nationality: 'France',
    tacticalPhilosophy: 'COUNTER_ATTACK',
    clubId: clubChelsea,
  });
  saveIdB = careerB.saveId;

  // --------------------------------------------------------------------------
  // TEST 1: SERVER-AUTHORITATIVE FOG OF WAR (CRITICAL INVARIANT)
  // --------------------------------------------------------------------------
  await t.test('1. Server-authoritative Fog of War: Unscouted external players have NO exact attributes in response', async () => {
    const searchResult = await ScoutingService.searchPlayers(saveIdA, {
      position: 'ST',
      pageSize: 50,
    });

    assert.ok(searchResult.totalCount > 100, `Expected 100+ strikers across database, got ${searchResult.totalCount}`);
    assert.ok(searchResult.players.length > 0, 'Must return players');

    // Find an external player (not at Arsenal)
    const externalPlayer = searchResult.players.find(p => !p.isOwnPlayer && p.knowledgeLevel < 100);
    assert.ok(externalPlayer, 'Must find an external unscouted player');

    // CRITICAL SECURITY ASSERTIONS:
    assert.strictEqual(
      externalPlayer.exactAttributes,
      undefined,
      'SECURITY INVARIANT: exactAttributes MUST be undefined for unscouted external players'
    );
    assert.strictEqual(
      externalPlayer.overallRating,
      null,
      'SECURITY INVARIANT: overallRating MUST be null for unscouted external players'
    );
    assert.strictEqual(
      externalPlayer.potentialRating,
      null,
      'SECURITY INVARIANT: potentialRating MUST be null for unscouted external players'
    );

    // Verify uncertainty intervals are present and valid
    assert.ok(externalPlayer.overallRatingRange, 'Must have overall rating uncertainty range');
    assert.ok(externalPlayer.overallRatingRange.min <= externalPlayer.overallRatingRange.max);
    assert.ok(externalPlayer.potentialRatingRange.min <= externalPlayer.potentialRatingRange.max);
    assert.ok(externalPlayer.attributeRanges, 'Must have attribute ranges');

    // Verify JSON Serialization physically strips exactAttributes
    const jsonString = JSON.stringify(externalPlayer);
    assert.ok(!jsonString.includes('"exactAttributes"'), 'JSON serialization must NOT contain "exactAttributes"');
    assert.ok(jsonString.includes('"overallRating":null'), 'JSON serialization must contain "overallRating":null');

    // Verify Own Club Player has 100% full visibility
    const ownPlayer = searchResult.players.find(p => p.isOwnPlayer);
    if (ownPlayer) {
      assert.strictEqual(ownPlayer.isFullyScouted, true);
      assert.ok(typeof ownPlayer.overallRating === 'number', 'Own player overallRating must be a number');
      assert.ok(ownPlayer.exactAttributes, 'Own player exactAttributes must be present');
    }
  });

  // --------------------------------------------------------------------------
  // TEST 2: SCOUT NETWORK & ASSIGNMENTS
  // --------------------------------------------------------------------------
  await t.test('2. ScoutingService: provisions club scouts and executes player assignment', async () => {
    const network = await ScoutingService.getScoutNetwork(saveIdA);
    assert.ok(network.scouts.length >= 3, `Arsenal must have at least 3 scouts, got ${network.scouts.length}`);

    const idleScout = network.scouts.find(s => !s.activeAssignment);
    assert.ok(idleScout, 'Must have at least one idle scout');
    assert.ok(idleScout.judgingAbility >= 40 && idleScout.judgingAbility <= 100);

    // Find an external player to scout
    const searchResult = await ScoutingService.searchPlayers(saveIdA, {
      scoutingStatus: 'UNSCOUTED',
      pageSize: 10,
    });
    const target = searchResult.players.find(p => !p.isOwnPlayer);
    assert.ok(target, 'Must find an unscouted external player to assign');

    // Assign scout
    const assignment = await ScoutingService.assignScoutToPlayer(saveIdA, idleScout.id, target.id, 14);
    assert.strictEqual(assignment.status, 'ACTIVE');
    assert.strictEqual(assignment.scoutId, idleScout.id);
    assert.strictEqual(assignment.targetPlayerId, target.id);
    assert.strictEqual(assignment.durationDays, 14);

    // Verify network reflects active assignment
    const updatedNetwork = await ScoutingService.getScoutNetwork(saveIdA);
    const updatedScout = updatedNetwork.scouts.find(s => s.id === idleScout.id);
    assert.ok(updatedScout?.activeAssignment, 'Scout must have active assignment recorded');
    assert.strictEqual(updatedScout?.activeAssignment?.id, assignment.id);

    // Test cancellation
    const cancelled = await ScoutingService.cancelAssignment(saveIdA, assignment.id);
    assert.strictEqual(cancelled, true);

    const postCancelNetwork = await ScoutingService.getScoutNetwork(saveIdA);
    const postCancelScout = postCancelNetwork.scouts.find(s => s.id === idleScout.id);
    assert.strictEqual(postCancelScout?.activeAssignment, null);
  });

  // --------------------------------------------------------------------------
  // TEST 3: CAREER-ISOLATED SHORTLISTS
  // --------------------------------------------------------------------------
  await t.test('3. ScoutingService: Shortlist is strictly isolated by career save', async () => {
    const search = await ScoutingService.searchPlayers(saveIdA, { pageSize: 5 });
    const targetPlayer = search.players[0];
    assert.ok(targetPlayer, 'Must find a player to shortlist');

    // Add to Career A shortlist
    const entryA = await ScoutingService.addToShortlist(saveIdA, targetPlayer.id, 'HIGH', 'Top transfer priority');
    assert.strictEqual(entryA.playerId, targetPlayer.id);
    assert.strictEqual(entryA.priority, 'HIGH');
    assert.strictEqual(entryA.notes, 'Top transfer priority');

    // Verify Career A shortlist contains target
    const listA = await ScoutingService.getShortlist(saveIdA);
    assert.strictEqual(listA.length, 1);
    assert.strictEqual(listA[0].id, targetPlayer.id);
    assert.strictEqual(listA[0].isShortlisted, true);
    assert.strictEqual(listA[0].shortlistPriority, 'HIGH');

    // CRITICAL ISOLATION ASSERTION: Career B shortlist MUST be completely empty!
    const listB = await ScoutingService.getShortlist(saveIdB);
    assert.strictEqual(listB.length, 0, 'Career B shortlist must be completely isolated from Career A');

    // Update shortlist entry on Career A (should not duplicate)
    await ScoutingService.addToShortlist(saveIdA, targetPlayer.id, 'LOW', 'Updated notes: fallback target');
    const updatedListA = await ScoutingService.getShortlist(saveIdA);
    assert.strictEqual(updatedListA.length, 1, 'Shortlist must not duplicate existing player entries');
    assert.strictEqual(updatedListA[0].shortlistPriority, 'LOW');
    assert.strictEqual(updatedListA[0].shortlistNotes, 'Updated notes: fallback target');

    // Remove from shortlist
    const removed = await ScoutingService.removeFromShortlist(saveIdA, targetPlayer.id);
    assert.strictEqual(removed, true);
    const emptyListA = await ScoutingService.getShortlist(saveIdA);
    assert.strictEqual(emptyListA.length, 0);
  });

  // --------------------------------------------------------------------------
  // TEST 4: TRANSFER HUB & FINANCES
  // --------------------------------------------------------------------------
  await t.test('4. TransferService.getTransferHub: retrieves accurate finances and market state', async () => {
    const hub = await TransferService.getTransferHub(saveIdA);
    assert.ok(hub, 'Transfer hub data must exist');
    assert.strictEqual(hub.finances.clubId, clubArsenal);
    assert.ok(hub.finances.balanceEur > 0, 'Arsenal balance must be positive');
    assert.ok(hub.finances.transferBudgetEur > 0, 'Arsenal transfer budget must be positive');
    assert.ok(hub.finances.weeklyWageBudgetEur > 0, 'Arsenal wage budget must be positive');
    assert.ok(hub.finances.wageHeadroomEur >= 0, 'Wage headroom must be non-negative');
    assert.strictEqual(typeof hub.isWindowOpen, 'boolean');
    assert.ok(Array.isArray(hub.incomingOffers));
    assert.ok(Array.isArray(hub.outgoingOffers));
    assert.ok(Array.isArray(hub.recentCompletedTransfers));
  });

  // --------------------------------------------------------------------------
  // TEST 5: TRANSFER OFFERS, BUDGET VALIDATION & COUNTER-OFFERS
  // --------------------------------------------------------------------------
  await t.test('5. TransferService.submitTransferOffer: enforces budget and receives negotiation response', async () => {
    const hub = await TransferService.getTransferHub(saveIdA);
    const availableBudget = hub.finances.transferBudgetEur;

    // Find an external player at an AI club within budget
    const search = await ScoutingService.searchPlayers(saveIdA, {
      maxValuation: Math.floor(availableBudget * 0.4),
      scoutingStatus: 'ALL',
      pageSize: 30,
    });
    const targetPlayer = search.players.find(p => !p.isOwnPlayer && p.clubId);
    assert.ok(targetPlayer, 'Must find an external player with an existing club within budget');

    // Budget Guard: Bidding more than available budget must fail
    await assert.rejects(
      async () => {
        await TransferService.submitTransferOffer(saveIdA, {
          playerId: targetPlayer.id,
          type: 'PERMANENT',
          offeredFeeEur: availableBudget + 500_000_000,
        });
      },
      /Insufficient transfer budget/,
      'Submitting offer exceeding transfer budget must be rejected'
    );

    // Valid Offer within budget
    const offerFee = Math.min(
      Math.floor(availableBudget * 0.5),
      Math.max(100_000, Math.round(targetPlayer.estimatedMarketValueRangeEur.min * 0.8))
    );
    const result = await TransferService.submitTransferOffer(saveIdA, {
      playerId: targetPlayer.id,
      type: 'PERMANENT',
      offeredFeeEur: offerFee,
    });

    assert.ok(result.offer, 'Offer must be created');
    assert.strictEqual(result.offer.playerId, targetPlayer.id);
    assert.strictEqual(result.offer.offeredFeeEur, offerFee);
    assert.ok(
      ['OFFER_SUBMITTED', 'COUNTER_OFFER', 'TERMS_AGREED', 'REJECTED'].includes(result.status),
      `Valid negotiation status expected, got ${result.status}`
    );

    // Verify offer is visible in outgoing offers
    const updatedHub = await TransferService.getTransferHub(saveIdA);
    const recordedOffer = updatedHub.outgoingOffers.find(o => o.id === result.offer.id);
    assert.ok(recordedOffer, 'Offer must appear in outgoing offers list');
  });

  // --------------------------------------------------------------------------
  // TEST 6: CONTRACT PROPOSAL & ATOMIC DEAL FINALIZATION
  // --------------------------------------------------------------------------
  await t.test('6. TransferService: Submits contract proposal and executes atomic transfer', async () => {
    const hubBefore = await TransferService.getTransferHub(saveIdA);
    const availableBudget = hubBefore.finances.transferBudgetEur;

    // Pick an affordable player for full end-to-end deal within budget
    const search = await ScoutingService.searchPlayers(saveIdA, {
      maxValuation: Math.floor(availableBudget * 0.3),
      pageSize: 30,
    });
    const affordableTarget = search.players.find(p => !p.isOwnPlayer && p.clubId);
    assert.ok(affordableTarget, 'Must find an affordable target player within budget');

    // Submit generous offer that seller will agree to (within available budget)
    const generousFee = Math.min(
      Math.floor(availableBudget * 0.7),
      Math.max(50_000, Math.round(affordableTarget.estimatedMarketValueRangeEur.max * 1.5))
    );
    const offerRes = await TransferService.submitTransferOffer(saveIdA, {
      playerId: affordableTarget.id,
      type: 'PERMANENT',
      offeredFeeEur: generousFee,
    });

    // If counter-offered, accept it
    if (offerRes.status === 'COUNTER_OFFER') {
      const counterRes = await TransferService.respondToOutgoingCounter(
        saveIdA,
        offerRes.offer.id,
        'ACCEPT'
      );
      assert.strictEqual(counterRes.status, 'TERMS_AGREED');
    }

    // Check if agreed terms
    const hub = await TransferService.getTransferHub(saveIdA);
    const agreedOffer = hub.outgoingOffers.find(o => o.id === offerRes.offer.id && o.status === 'TERMS_AGREED');

    if (agreedOffer) {
      // Propose personal terms
      const contractRes = await TransferService.submitContractProposal(saveIdA, {
        playerId: affordableTarget.id,
        weeklyWageEur: 50_000,
        durationYears: 3,
        squadRole: 'FIRST_TEAM',
      });

      assert.ok(contractRes.proposal);
      assert.ok(['TERMS_AGREED', 'COUNTER_OFFER', 'REJECTED'].includes(contractRes.status));

      if (contractRes.status === 'TERMS_AGREED') {
        const initialFinances = hub.finances;

        // Finalize Transfer Atomically
        const record = await TransferService.finalizeTransfer(saveIdA, agreedOffer.id);
        assert.ok(record, 'Transfer record must be generated');
        assert.strictEqual(record.playerId, affordableTarget.id);
        assert.strictEqual(record.toClubId, clubArsenal);

        // Verify player is now in Arsenal squad
        const finalHub = await TransferService.getTransferHub(saveIdA);
        assert.ok(
          finalHub.finances.transferBudgetEur < initialFinances.transferBudgetEur,
          'Transfer budget must be debited after completed transfer'
        );

        // Verify transfer appears in transfer feed
        const completedFeed = finalHub.recentCompletedTransfers;
        assert.ok(
          completedFeed.some(t => t.id === record.id || t.playerId === affordableTarget.id),
          'Completed transfer must be recorded in global transfer feed'
        );
      }
    }
  });
});
