import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { InboxEngine } from '@fbm/engine';

const repoRoot = findRepoRoot();
const TEST_DB = path.join(repoRoot, 'data', 'fbm_test_s9_5_inbox.db');
process.env.DATABASE_URL = `file:${TEST_DB.replace(/\\/g, '/')}`;
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
prepareTestDatabase();

const { prisma } = await import('../src/server/db/client.ts');
const { CareerService } = await import('../src/server/services/career.service.ts');
const { InboxService } = await import('../src/server/services/inbox.service.ts');

test.after(() => {
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${TEST_DB}${suffix}`;
    if (fs.existsSync(p)) {
      try { fs.unlinkSync(p); } catch {}
    }
  }
});

test('S9.5: Inbox Actionable Decisions, Read/Resolve Separation & Calendar Stopping Rules', async (t) => {
  let saveId = '';

  await t.test('1. Setup isolated career and verify non-blocking unread message does not stop calendar', async () => {
    const club = await prisma.club.findFirst({ where: { competitionId: 'GB1' } });
    assert.ok(club, 'Expected a GB1 club in test DB');
    const created = await CareerService.createCareer({
      managerName: 'S95 Tester',
      nationality: 'England',
      tacticalPhilosophy: 'GEGENPRESS',
      clubId: club.id,
    });
    saveId = created.saveId;

    const loaded = await CareerService.loadCareerWorld(saveId);
    const cs = loaded.world.getOrHydrateCareerState({
      managerName: loaded.metadata.managerName,
      managerNationality: loaded.metadata.managerNationality,
      tacticalPhilosophy: loaded.metadata.tacticalPhilosophy as any,
      clubId: loaded.metadata.clubId,
    });
    const curDate = loaded.world.currentDate.toISOString().slice(0, 10);

    InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
      eventKey: 'info_unread_test',
      category: 'BOARD_OBJECTIVES',
      date: curDate,
      title: 'Optional Info Notice',
      content: 'This unread informational message should not block calendar progression.',
      priority: 'NORMAL',
    });
    await CareerService.saveCareerWorld(saveId, loaded.world, loaded.metadata, loaded.version);

    const prog = await CareerService.deriveProgressionState(saveId, loaded.world, loaded.version);
    assert.notEqual(prog.status, 'DECISION_REQUIRED');
  });

  await t.test('2. Incoming transfer offer in inbox: Read separation, Accept, Duplicate guard & Persistence', async () => {
    const loaded = await CareerService.loadCareerWorld(saveId);
    const cs = loaded.world.getOrHydrateCareerState({
      managerName: loaded.metadata.managerName,
      managerNationality: loaded.metadata.managerNationality,
      tacticalPhilosophy: loaded.metadata.tacticalPhilosophy as any,
      clubId: loaded.metadata.clubId,
    });
    const curDate = loaded.world.currentDate.toISOString().slice(0, 10);
    const humanClubId = cs.humanManager.currentClubId!;
    const player = loaded.world.players.find((p) => p.clubId === humanClubId)!;
    const buyer = loaded.world.clubs.find((c) => c.id !== humanClubId)!;

    const offer = loaded.world.transferMarket.negotiations.submitTransferOffer(
      {
        playerId: player.id,
        buyingClubId: buyer.id,
        sellingClubId: humanClubId,
        type: 'PERMANENT',
        offeredFeeEur: 15_000_000,
      },
      curDate
    );

    const msg = InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
      eventKey: `tr_in_${offer.id}_r1`,
      category: 'TRANSFER_OFFER',
      date: curDate,
      title: `Incoming Offer for ${player.name}`,
      content: `${buyer.name} offered €15,000,000.`,
      priority: 'HIGH',
      decisionType: 'TRANSFER_INCOMING',
      operationId: offer.id,
      actionStatus: 'PENDING',
      mandatory: false,
    })!;
    await CareerService.saveCareerWorld(saveId, loaded.world, loaded.metadata, loaded.version);

    // Reading must NOT resolve decision
    const inboxBefore = await InboxService.getInbox(saveId);
    const foundBefore = inboxBefore.messages.find((m) => m.id === msg.id)!;
    assert.equal(foundBefore.read, false);
    assert.equal(foundBefore.actionStatus, 'PENDING');
    assert.deepEqual(foundBefore.availableActions, ['ACCEPT', 'REJECT', 'COUNTER']);

    await InboxService.markRead(saveId, msg.id, inboxBefore.version, false);
    const inboxAfterRead = await InboxService.getInbox(saveId);
    const foundAfterRead = inboxAfterRead.messages.find((m) => m.id === msg.id)!;
    assert.equal(foundAfterRead.read, true);
    assert.equal(foundAfterRead.actionStatus, 'PENDING');

    // Stale version conflict check
    await assert.rejects(
      () => InboxService.resolveDecision(saveId, msg.id, { action: 'ACCEPT', expectedVersion: inboxBefore.version }),
      /ConcurrencyConflict/
    );

    // Accept decision
    const resolved = await InboxService.resolveDecision(saveId, msg.id, {
      action: 'ACCEPT',
      expectedVersion: inboxAfterRead.version,
    });
    assert.equal(resolved.actionStatus, 'ACCEPTED');

    // Marking unread must NOT re-enable resolved decision
    await InboxService.markRead(saveId, msg.id, resolved.version, true);
    const inboxAfterUnread = await InboxService.getInbox(saveId);
    const foundAfterUnread = inboxAfterUnread.messages.find((m) => m.id === msg.id)!;
    assert.equal(foundAfterUnread.read, false);
    assert.equal(foundAfterUnread.actionStatus, 'ACCEPTED');
    assert.deepEqual(foundAfterUnread.availableActions, []);

    await assert.rejects(
      () => InboxService.resolveDecision(saveId, msg.id, { action: 'REJECT', expectedVersion: inboxAfterUnread.version }),
      /DecisionAlreadyResolved/
    );
  });

  await t.test('3. Mandatory manager renewal blocks calendar until resolved, then resumes', async () => {
    const loaded = await CareerService.loadCareerWorld(saveId);
    const cs = loaded.world.getOrHydrateCareerState({
      managerName: loaded.metadata.managerName,
      managerNationality: loaded.metadata.managerNationality,
      tacticalPhilosophy: loaded.metadata.tacticalPhilosophy as any,
      clubId: loaded.metadata.clubId,
    });
    const curDate = loaded.world.currentDate.toISOString().slice(0, 10);
    const renId = 'ren_s95_test_1';
    cs.boardState!.pendingRenewalOffer = {
      id: renId,
      stintId: cs.boardState!.stintId,
      clubId: cs.boardState!.clubId,
      offeredDate: curDate,
      expiresDate: '2099-12-31',
      weeklyWageEur: 65000,
      durationYears: 2,
      signingBonusEur: 100000,
      status: 'PENDING',
      counterRoundsUsed: 0,
      maxCounterRounds: 2,
    };
    const msg = InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
      eventKey: `ren_msg_${renId}`,
      category: 'RENEWAL_OFFER',
      date: curDate,
      title: 'Board Contract Renewal',
      content: 'The board wants you to sign a 2-year extension.',
      priority: 'HIGH',
      decisionType: 'MANAGER_RENEWAL',
      operationId: renId,
      actionStatus: 'PENDING',
      mandatory: true,
      deadlineDate: '2099-12-31',
    })!;
    const saved = await CareerService.saveCareerWorld(saveId, loaded.world, loaded.metadata, loaded.version);

    const blockedProg = await CareerService.deriveProgressionState(saveId, loaded.world, saved.version);
    assert.equal(blockedProg.status, 'DECISION_REQUIRED');
    assert.equal(blockedProg.canAdvance, false);
    assert.equal(blockedProg.stopReason, 'MANDATORY_INBOX_DECISION');

    const blockedAdv = await CareerService.advanceCareerDay(saveId, saved.version, { mode: 'DAY' });
    assert.equal(blockedAdv.daysAdvanced, 0);
    assert.equal(blockedAdv.progression.status, 'DECISION_REQUIRED');

    const inboxNow = await InboxService.getInbox(saveId);
    const resolved = await InboxService.resolveDecision(saveId, msg.id, {
      action: 'ACCEPT',
      expectedVersion: inboxNow.version,
    });
    assert.equal(resolved.actionStatus, 'ACCEPTED');
    assert.notEqual(resolved.progression.status, 'DECISION_REQUIRED');

    const resumedAdv = await CareerService.advanceCareerDay(saveId, resolved.version, { mode: 'DAY' });
    assert.equal(resumedAdv.daysAdvanced, 1);
  });

  await t.test('4. Expired decision is rejected cleanly and marked EXPIRED', async () => {
    const loaded = await CareerService.loadCareerWorld(saveId);
    const cs = loaded.world.getOrHydrateCareerState({
      managerName: loaded.metadata.managerName,
      managerNationality: loaded.metadata.managerNationality,
      tacticalPhilosophy: loaded.metadata.tacticalPhilosophy as any,
      clubId: loaded.metadata.clubId,
    });
    const msg = InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
      eventKey: 'expired_decision_test',
      category: 'BOARD_DECISION',
      date: '2020-01-01',
      title: 'Expired Board Query',
      content: 'This decision has already passed its deadline.',
      decisionType: 'BOARD_DECISION',
      actionStatus: 'PENDING',
      deadlineDate: '2020-01-05',
    })!;
    const saved = await CareerService.saveCareerWorld(saveId, loaded.world, loaded.metadata, loaded.version);

    await assert.rejects(
      () => InboxService.resolveDecision(saveId, msg.id, { action: 'ACKNOWLEDGE', expectedVersion: saved.version }),
      /DecisionExpired/
    );

    const inboxAfter = await InboxService.getInbox(saveId);
    const expiredMsg = inboxAfter.messages.find((m) => m.id === msg.id)!;
    assert.equal(expiredMsg.actionStatus, 'EXPIRED');
    assert.deepEqual(expiredMsg.availableActions, []);
  });
});
