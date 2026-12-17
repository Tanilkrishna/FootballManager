process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { PreMatchValidator } from '@fbm/engine';
import { worldRepository } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { SquadService } from '../src/server/services/squad.service.ts';
import { SquadOperationsService } from '../src/server/services/squad-operations.service.ts';
import { TransferService } from '../src/server/services/transfer.service.ts';
import { ScoutingService } from '../src/server/services/scouting.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { InteractiveMatchService } from '../src/server/services/interactive-match.service.ts';

const BASELINE_CORE_HASH = '23117384fd8f688d12a3e5b4ec25cdf7c9f7e2144df30aa6e4ab6bdedcbee73b';
const BASELINE_SAVE_COUNT = 219;

function getCoreDbDiagnostics() {
  const repoRoot = findRepoRoot();
  const coreDbPath = path.resolve(repoRoot, 'data/fbm_core.db');
  const buf = fs.readFileSync(coreDbPath);
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(coreDbPath, { readOnly: true });
  const saves = db.prepare('SELECT count(*) as count FROM save_games').get();
  db.close();
  return { hash, saveCount: Number(saves.count) };
}

test('S9.4: Squad Management, Contract Negotiation, Loans & Competition Registration Suite', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  const initial = getCoreDbDiagnostics();
  assert.strictEqual(initial.hash, BASELINE_CORE_HASH);
  assert.strictEqual(initial.saveCount, BASELINE_SAVE_COUNT);

  t.after(async () => {
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }
    const final = getCoreDbDiagnostics();
    assert.strictEqual(final.hash, BASELINE_CORE_HASH);
    assert.strictEqual(final.saveCount, BASELINE_SAVE_COUNT);
  });

  await t.test('1. Unified Squad Info, Morale Default, Depth & Scouting Fog-of-War', async () => {
    const init = await CareerService.createCareer({
      managerName: 'Squad Lead',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: '11', // Arsenal FC
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const overview = await SquadService.getSquadOverview(saveId);
    assert.ok(overview.players.length >= 20);
    assert.strictEqual(overview.players[0].morale, 70, 'Absent legacy morale defaults to 70 on read');
    assert.ok(overview.depth.positions.length === 12);
    assert.ok(overview.loans);

    const profile = await SquadService.getPlayerProfile(saveId, overview.players[0].id);
    assert.strictEqual(profile.morale, 70);
    assert.strictEqual(profile.loan.status, 'OWNED');

    // Fog of War masked sort/filter check
    const scoutSearch = await ScoutingService.searchPlayers(saveId, {
      sortField: 'ratingRange',
      sortOrder: 'desc',
      pageSize: 5,
    });
    for (const p of scoutSearch.players) {
      if (!p.isOwnPlayer) {
        assert.strictEqual(p.overallRating, null, 'Unscouted OVR must remain null');
      }
    }
  });

  await t.test('2. Contract Renewal Lifecycle: Counter -> Accept -> Finalize, Rejection, Guards & Persistence', async () => {
    const init = await CareerService.createCareer({
      managerName: 'Contract Boss',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: '11',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const overview = await SquadService.getSquadOverview(saveId);
    const target = overview.players.find((p) => p.loanStatus === 'OWNED')!;
    const state0 = await SquadOperationsService.getPlayerContractState(saveId, target.id);
    assert.strictEqual(state0.canRenew, true);
    const oldWage = state0.currentContract!.weeklyWageEur;
    const cashBefore = state0.finances.balanceEur;

    // 1. Lowball rejection (< 70%)
    const lowRes = await SquadOperationsService.handleContractRenewal(saveId, target.id, {
      action: 'PROPOSE',
      weeklyWageEur: Math.max(500, Math.round(oldWage * 0.4)),
      durationYears: 3,
      squadRole: state0.currentContract!.squadRole,
      expectedVersion: state0.version,
    });
    assert.strictEqual(lowRes.proposal.status, 'REJECTED');

    // 2. Counter-offer (80% of expectation) -> ACCEPT_COUNTER -> FINALIZE
    const counterProp = await SquadOperationsService.handleContractRenewal(saveId, target.id, {
      action: 'PROPOSE',
      weeklyWageEur: Math.round(oldWage * 0.8),
      durationYears: 4,
      squadRole: 'KEY_PLAYER',
      signingBonusEur: 50_000,
      agentFeeEur: 10_000,
      expectedVersion: lowRes.version,
    });
    assert.strictEqual(counterProp.proposal.status, 'COUNTER_OFFER');

    const accepted = await SquadOperationsService.handleContractRenewal(saveId, target.id, {
      action: 'ACCEPT_COUNTER',
      proposalId: counterProp.proposal.id,
      expectedVersion: counterProp.version,
    });
    assert.strictEqual(accepted.proposal.status, 'TERMS_AGREED');

    const finalized = await SquadOperationsService.handleContractRenewal(saveId, target.id, {
      action: 'FINALIZE',
      proposalId: accepted.proposal.id,
      expectedVersion: accepted.version,
    });
    assert.strictEqual(finalized.proposal.status, 'COMPLETED');
    assert.ok(finalized.renewedContract);

    // Duplicate finalization must fail
    await assert.rejects(
      () =>
        SquadOperationsService.handleContractRenewal(saveId, target.id, {
          action: 'FINALIZE',
          proposalId: accepted.proposal.id,
          expectedVersion: finalized.version,
        }),
      /already been finalized/
    );

    // Stale version must throw ConcurrencyConflict
    await assert.rejects(
      () =>
        SquadOperationsService.handleContractRenewal(saveId, target.id, {
          action: 'PROPOSE',
          weeklyWageEur: oldWage,
          durationYears: 2,
          expectedVersion: finalized.version - 1,
        }),
      /ConcurrencyConflict/
    );

    // Verify cash deducted once (50k + 10k = 60k) and persisted after reload
    const stateAfter = await SquadOperationsService.getPlayerContractState(saveId, target.id);
    assert.strictEqual(stateAfter.finances.balanceEur, cashBefore - 60_000);
    assert.strictEqual(stateAfter.currentContract!.weeklyWageEur, finalized.renewedContract!.weeklyWageEur);
    assert.strictEqual(stateAfter.currentContract!.endDate, finalized.renewedContract!.endDate);
  });

  await t.test('3. Loan Lifecycle: Incoming Loan Offer -> Finalize -> Outgoing Loan & Recall', async () => {
    const init = await CareerService.createCareer({
      managerName: 'Loan Director',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: '11',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const search = await ScoutingService.searchPlayers(saveId, { pageSize: 10 });
    const extPlayer = search.players.find((p) => !p.isOwnPlayer && p.clubId !== 'Free Agent')!;
    const offerRes = await TransferService.submitTransferOffer(saveId, {
      playerId: extPlayer.id,
      type: 'LOAN',
      offeredFeeEur: 0,
      loanDurationMonths: 6,
      loanFeeEur: 250_000,
      loanWageContributionPct: 100,
    });
    assert.strictEqual(offerRes.status, 'TERMS_AGREED');

    const trf = await TransferService.finalizeTransfer(saveId, offerRes.offer.id);
    assert.strictEqual(trf.transferType, 'LOAN');

    const overview = await SquadService.getSquadOverview(saveId);
    assert.ok(overview.loans.loanedIn.some((l) => l.playerId === extPlayer.id), 'Player must appear in loanedIn');

    // Loaned-in player cannot have parent contract renewed by borrowing club
    const loanedInContract = await SquadOperationsService.getPlayerContractState(saveId, extPlayer.id);
    assert.strictEqual(loanedInContract.canRenew, false);

    // Test outgoing loan & recall
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const ownP = world.players.find((p) => p.clubId === '11' && p.id !== extPlayer.id)!;
    const otherClub = world.clubs.find((c) => c.id !== '11')!;
    const outLoan = world.transferMarket.loans.createLoan(
      {
        playerId: ownP.id,
        parentClubId: '11',
        borrowingClubId: otherClub.id,
        startDate: world.currentDate.toISOString().split('T')[0],
        endDate: '2025-05-31',
        wageContributionPct: 50,
        loanFeeEur: 100_000,
        canBeRecalled: true,
      },
      ownP,
      world.transferMarket.finances,
      world.transferMarket.contracts
    );
    const { version: vLoan } = await CareerService.saveCareerWorld(saveId, world, metadata, version);

    const recalled = await SquadOperationsService.recallLoan(saveId, outLoan.id, vLoan);
    assert.strictEqual(recalled.loan.isActive, false);

    // Duplicate recall must fail
    await assert.rejects(
      () => SquadOperationsService.recallLoan(saveId, outLoan.id, recalled.version),
      /not found/
    );

    const overviewAfter = await SquadService.getSquadOverview(saveId);
    assert.ok(overviewAfter.players.some((p) => p.id === ownP.id), 'Recalled player must be back in parent club squad');
  });

  await t.test('4. Competition Registration: Atomic Rejection, Valid Submission & Matchday Integration', async () => {
    const init = await CareerService.createCareer({
      managerName: 'Reg Manager',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: '11',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const reg0 = await SquadOperationsService.getRegistrationState(saveId);
    assert.strictEqual(reg0.isRegistrationWindowOpen, true);

    // Duplicate IDs rejected atomically
    await assert.rejects(
      () => SquadOperationsService.submitRegistration(saveId, [reg0.players[0].id, reg0.players[0].id], reg0.version),
      /Duplicate/
    );

    // Valid senior subset respecting Premier League non-HG <= 17 rule (leave one senior player out)
    const seniorCandidates = reg0.players.filter((p) => !p.isYouthExempt && !p.isAgeVerificationRequired);
    const hgPlayers = seniorCandidates.filter(
      (p) => p.homegrownClassification === 'CLUB_TRAINED' || p.homegrownClassification === 'ASSOCIATION_TRAINED'
    );
    const nonHgPlayers = seniorCandidates.filter(
      (p) => p.homegrownClassification !== 'CLUB_TRAINED' && p.homegrownClassification !== 'ASSOCIATION_TRAINED'
    );
    // Overflow non-HG (>17) must be rejected atomically
    if (nonHgPlayers.length > 17) {
      await assert.rejects(
        () => SquadOperationsService.submitRegistration(saveId, nonHgPlayers.map((p) => p.id), reg0.version),
        /non-homegrown/
      );
    }
    const maxNonHg = Math.max(0, reg0.rules.maxSquadSize - reg0.rules.minHomegrownPlayers);
    const validNonHg = nonHgPlayers.slice(0, maxNonHg - 1);
    const excludedPlayer = nonHgPlayers[nonHgPlayers.length - 1];
    const submittedIds = Array.from(new Set([...hgPlayers, ...validNonHg].map((p) => p.id)));

    const regDone = await SquadOperationsService.submitRegistration(saveId, submittedIds, reg0.version);
    assert.ok(regDone.registration.registeredPlayerIds.includes(submittedIds[0]));
    assert.ok(!regDone.registration.registeredPlayerIds.includes(excludedPlayer.id));

    // Verify PreMatchValidator blocks the excluded unregistered player
    const { world } = await CareerService.loadCareerWorld(saveId);
    const nextFix = world.fixtures.find(
      (f) => f.status === 'SCHEDULED' && (f.homeClubId === '11' || f.awayClubId === '11')
    )!;
    const prep = await MatchdayService.getPreparation(saveId, nextFix.id);
    prep.startingXI[1].playerId = excludedPlayer.id;
    const val = PreMatchValidator.validate({
      saveId,
      world,
      fixtureId: nextFix.id,
      clubId: '11',
      preparation: prep,
      expectedVersion: prep.version,
    });
    assert.strictEqual(val.valid, false, 'Unregistered player must be rejected by PreMatchValidator');

    // Active interactive match session blocks contract renewal & registration
    const avail = await MatchdayService.getSquadAvailability(saveId, nextFix.id);
    const elig = avail.players.filter((p) => p.isEligibleForSelection);
    const gk = elig.find((p) => p.primaryPosition === 'GK')!;
    const out = elig.filter((p) => p.primaryPosition !== 'GK');
    const chosen = [gk.id, ...out.slice(0, 10).map((p) => p.id)];
    const starters = prep.startingXI.map((slot, idx) => ({
      slotId: slot.slotId,
      playerId: chosen[idx],
      assignedPosition: slot.assignedPosition,
      role: slot.role,
    }));
    const savedPrep = await MatchdayService.savePreparation(saveId, nextFix.id, {
      formationId: prep.formationId,
      starters,
      substitutePlayerIds: out.slice(10, 17).map((p) => p.id),
      captainId: starters[0].playerId,
      viceCaptainId: starters[1].playerId,
      teamInstructions: prep.teamInstructions,
      expectedVersion: prep.version,
    });
    await MatchdayService.markPreparationReady(saveId, nextFix.id, savedPrep.version);
    await InteractiveMatchService.startOrResumeSession(saveId, nextFix.id);

    await assert.rejects(
      () => SquadOperationsService.submitRegistration(saveId, submittedIds, regDone.version),
      /ActiveMatchSessionPending/
    );
  });
});
