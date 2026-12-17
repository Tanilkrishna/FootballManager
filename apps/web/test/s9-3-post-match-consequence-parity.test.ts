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
import { PostMatchConsequenceEngine } from '@fbm/engine';
import { worldRepository, StaleFencingTokenError } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';
import { MatchSimulationService } from '../src/server/services/match-simulation.service.ts';
import { InteractiveMatchService } from '../src/server/services/interactive-match.service.ts';
import { PostMatchProcessingService } from '../src/server/services/post-match-processing.service.ts';
import { WorldDataLoader } from '../src/server/engine/world-loader.ts';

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

async function prepareReadyLineup(saveId: string, fixtureId: string) {
  const avail = await MatchdayService.getSquadAvailability(saveId, fixtureId);
  const prep = await MatchdayService.getPreparation(saveId, fixtureId);
  const eligible = avail.players.filter((p) => p.isEligibleForSelection);
  const gk = eligible.find((p) => p.primaryPosition === 'GK')!;
  const out = eligible.filter((p) => p.primaryPosition !== 'GK');
  const chosen = [gk.id, ...out.slice(0, 10).map((p) => p.id)];
  const starters = prep.startingXI.map((slot, idx) => ({
    slotId: slot.slotId,
    playerId: chosen[idx],
    assignedPosition: slot.assignedPosition,
    role: slot.role,
  }));
  const saved = await MatchdayService.savePreparation(saveId, fixtureId, {
    formationId: prep.formationId,
    starters,
    substitutePlayerIds: out.slice(10, 17).map((p) => p.id),
    captainId: starters[0].playerId,
    viceCaptainId: starters[1].playerId,
    teamInstructions: prep.teamInstructions,
    expectedVersion: prep.version,
  });
  await MatchdayService.markPreparationReady(saveId, fixtureId, saved.version);
  return { starters };
}

test('S9.3: Post-Match Consequence Parity & Exactly-Once Persistence Suite', async (t) => {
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

  await t.test('1. Domain unit: PostMatchConsequenceEngine morale boundaries, participation & outcome parity', () => {
    const mockFix: any = { id: 'f1', status: 'COMPLETED', homeClubId: 'H', awayClubId: 'A' };
    const hStar: any = { id: 'p1', clubId: 'H', morale: 98, isRetired: false };
    const hBench: any = { id: 'p2', clubId: 'H', morale: 70, isRetired: false };
    const aRed: any = { id: 'p3', clubId: 'A', morale: 3, isRetired: false };

    const res = PostMatchConsequenceEngine.applyMatchMorale({
      fixture: mockFix,
      homeScore: 2,
      awayScore: 0,
      homeSquad: [hStar, hBench],
      awaySquad: [aRed],
      performances: [
        { playerId: 'p1', minutesPlayed: 90, rating: 8.5, goals: 1, redCards: 0 } as any,
        { playerId: 'p3', minutesPlayed: 60, rating: 5.2, goals: 0, redCards: 1 } as any,
      ],
    });

    assert.strictEqual(res.updatedCount, 3);
    assert.strictEqual(hStar.morale, 100, 'Morale must clamp at MAX_MORALE (100)');
    assert.strictEqual(hBench.morale, 71, 'Unused home winner gets +1');
    assert.strictEqual(aRed.morale, 0, 'Morale must clamp at MIN_MORALE (0)');
  });

  await t.test('2. Instant simulation post-match awards gate receipts, updates morale, persists, and blocks duplicate payments', async () => {
    const init = await CareerService.createCareer({
      managerName: 'Instant Parity',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: '10004', // Paris FC (Home in Round 1: fix_FR1_r1_m3)
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const { world: w0 } = await CareerService.loadCareerWorld(saveId);
    const homeFix = w0.fixtures.find((f) => f.homeClubId === '10004' && f.status === 'SCHEDULED')!;
    const balBefore = w0.transferMarket.finances.getFinances('10004')!.balanceEur;
    const txCountBefore = w0.transferMarket.finances.getTransactions('10004').length;

    await prepareReadyLineup(saveId, homeFix.id);
    await MatchSimulationService.simulateMatch(saveId, homeFix.id);

    const pmRes = await PostMatchProcessingService.processPostMatch(saveId, homeFix.id);
    assert.strictEqual(pmRes.alreadyCompleted, false);
    const stage: any = pmRes.stageResults;
    assert.ok(stage.morale && stage.morale.updatedCount > 0, 'Morale stage must update squad');
    assert.ok(stage.gateReceipts && stage.gateReceipts.processed === true, 'Home match must process gate receipts');
    assert.ok(stage.gateReceipts.attendance > 0, 'Attendance must be positive');
    assert.ok(stage.gateReceipts.netMatchdayTicketRevenueEur > 0, 'Gate revenue must be positive');

    // Duplicate POST must return alreadyCompleted=true and zero duplicate financial mutations
    const pmRetry = await PostMatchProcessingService.processPostMatch(saveId, homeFix.id);
    assert.strictEqual(pmRetry.alreadyCompleted, true);
    assert.ok((pmRetry.stageResults as any)?.gateReceipts?.processed === true);

    // Reload world and verify balance, transaction ledger, and morale persisted exactly once
    const { world: wAfter, version: vAfter } = await CareerService.loadCareerWorld(saveId);
    const balAfter = wAfter.transferMarket.finances.getFinances('10004')!.balanceEur;
    const txsAfter = wAfter.transferMarket.finances.getTransactions('10004');
    const gateTxs = txsAfter.filter((tx) => tx.referenceId === `gate_${homeFix.id}`);
    assert.strictEqual(gateTxs.length, 1, 'Exactly one MATCHDAY_INCOME gate receipt transaction must exist');
    assert.strictEqual(balAfter, balBefore + stage.gateReceipts.netMatchdayTicketRevenueEur);
    assert.strictEqual(txsAfter.length, txCountBefore + 1);

    // Verify advancing calendar across matchday does NOT duplicate gate receipts
    await CareerService.advanceCareerDay(saveId, vAfter, { mode: 'DAY', humanMatchPolicy: 'SKIP_HUMAN_FIXTURES' });
    const { world: wNextDay } = await CareerService.loadCareerWorld(saveId);
    const gateTxsNextDay = wNextDay.transferMarket.finances
      .getTransactions('10004')
      .filter((tx) => tx.referenceId === `gate_${homeFix.id}`);
    assert.strictEqual(gateTxsNextDay.length, 1, 'Daily tick must never duplicate gate receipts');
  });

  await t.test('3. Interactive match post-match produces morale & gate receipt parity + away match isolation', async () => {
    const init = await CareerService.createCareer({
      managerName: 'Interactive Parity',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: '10004',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const { world: w0 } = await CareerService.loadCareerWorld(saveId);
    // Find an AWAY fixture for Paris FC (fix_FR1_r2_m4: Olympique Marseille vs Paris FC)
    const awayFix = w0.fixtures.find((f) => f.awayClubId === '10004' && f.status === 'SCHEDULED')!;
    const humanBalBefore = w0.transferMarket.finances.getFinances('10004')!.balanceEur;
    const homeBalBefore = w0.transferMarket.finances.getFinances(awayFix.homeClubId)!.balanceEur;

    await prepareReadyLineup(saveId, awayFix.id);
    const s1 = await InteractiveMatchService.startOrResumeSession(saveId, awayFix.id);
    const s2 = await InteractiveMatchService.completeMatch(saveId, awayFix.id, s1.sessionVersion, 's9-3-complete');
    assert.strictEqual(s2.status, 'COMPLETED');

    const pmRes = await PostMatchProcessingService.processPostMatch(saveId, awayFix.id);
    assert.strictEqual(pmRes.alreadyCompleted, false);
    const stage: any = pmRes.stageResults;
    assert.ok(stage.morale && stage.morale.updatedCount > 0);
    assert.strictEqual(stage.gateReceipts.homeClubId, awayFix.homeClubId);
    assert.strictEqual(stage.gateReceipts.processed, true);

    const { world: wAfter } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(
      wAfter.transferMarket.finances.getFinances('10004')!.balanceEur,
      humanBalBefore,
      'Away club must NOT receive home gate receipts'
    );
    assert.strictEqual(
      wAfter.transferMarket.finances.getFinances(awayFix.homeClubId)!.balanceEur,
      homeBalBefore + stage.gateReceipts.netMatchdayTicketRevenueEur,
      'Home club must receive gate receipts in interactive mode'
    );
  });

  await t.test('4. Failure injection, expired lease recovery & stale fencing token rejection preserve exactly-once finances', async () => {
    const init = await CareerService.createCareer({
      managerName: 'Fault Tolerance',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: '10004',
    });
    const saveId = init.saveId;
    createdSaveIds.push(saveId);

    const { world: w0 } = await CareerService.loadCareerWorld(saveId);
    const homeFix = w0.fixtures.find((f) => f.homeClubId === '10004' && f.status === 'SCHEDULED')!;
    const balBefore = w0.transferMarket.finances.getFinances('10004')!.balanceEur;

    await prepareReadyLineup(saveId, homeFix.id);
    await MatchSimulationService.simulateMatch(saveId, homeFix.id);

    // Inject failure AFTER in-memory financial mutation before commit
    await assert.rejects(
      () =>
        PostMatchProcessingService.processPostMatch(saveId, homeFix.id, {
          customSteps: [
            PostMatchProcessingService.createGateReceiptsStep(),
            () => {
              throw new Error('InjectedPostGateFailure');
            },
          ],
        }),
      /InjectedPostGateFailure/
    );

    // Verify DB balance & gate transactions are completely unmutated (rolled back)
    const { world: wAfterFail } = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(wAfterFail.transferMarket.finances.getFinances('10004')!.balanceEur, balBefore);
    assert.strictEqual(
      wAfterFail.transferMarket.finances.getTransactions('10004').filter((t) => t.referenceId === `gate_${homeFix.id}`).length,
      0
    );

    // Acquire lease with 1ms timeout, let it expire, reclaim, and verify stale worker is rejected
    const lock1 = await worldRepository.acquirePostMatchLock({ careerId: saveId, fixtureId: homeFix.id, lockTimeoutMs: 1 });
    await new Promise((r) => setTimeout(r, 30));
    const retryPm = await PostMatchProcessingService.processPostMatch(saveId, homeFix.id);
    assert.strictEqual(retryPm.reclaimed, true);
    assert.strictEqual(retryPm.alreadyCompleted, false);

    await assert.rejects(
      () =>
        worldRepository.startPostMatchProcessing({
          careerId: saveId,
          fixtureId: homeFix.id,
          lockToken: lock1.record.lockToken!,
          fencingVersion: lock1.record.fencingVersion,
        }),
      StaleFencingTokenError
    );
  });

  await t.test('5. Autonomous simulation determinism preserved with shared PostMatchConsequenceEngine', async () => {
    const wA = await WorldDataLoader.createFreshWorld(1337);
    const wB = await WorldDataLoader.createFreshWorld(1337);
    for (let d = 0; d < 4; d++) {
      await wA.advanceDay();
      await wB.advanceDay();
    }
    const morA = wA.players.slice(0, 50).map((p) => `${p.id}:${p.morale ?? 70}`);
    const morB = wB.players.slice(0, 50).map((p) => `${p.id}:${p.morale ?? 70}`);
    assert.deepStrictEqual(morA, morB);
  });
});
