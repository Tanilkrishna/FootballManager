import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as crypto from 'node:crypto';
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { InboxEngine, SquadSelector } from '@fbm/engine';

const repoRoot = findRepoRoot();
const TEST_DB = path.join(repoRoot, 'data', 'fbm_test_s9_10_gate.db');
process.env.DATABASE_URL = `file:${TEST_DB.replace(/\\/g, '/')}`;
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
prepareTestDatabase();

const { prisma } = await import('../src/server/db/client.ts');
const { CareerService } = await import('../src/server/services/career.service.ts');
const { DashboardService } = await import('../src/server/services/dashboard.service.ts');
const { InboxService } = await import('../src/server/services/inbox.service.ts');
const { TacticsService } = await import('../src/server/services/tactics.service.ts');
const { MatchdayService } = await import('../src/server/services/matchday.service.ts');
const { InteractiveMatchService } = await import('../src/server/services/interactive-match.service.ts');
const { MatchSimulationService } = await import('../src/server/services/match-simulation.service.ts');
const { PostMatchProcessingService } = await import('../src/server/services/post-match-processing.service.ts');
const { InfrastructureService } = await import('../src/server/services/infrastructure.service.ts');

const BASELINE_CORE_HASH = '23117384fd8f688d12a3e5b4ec25cdf7c9f7e2144df30aa6e4ab6bdedcbee73b';

function getCoreHash(): string {
  const buf = fs.readFileSync(path.join(repoRoot, 'data', 'fbm_core.db'));
  return crypto.createHash('sha256').update(buf).digest('hex');
}

test.after(() => {
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${TEST_DB}${suffix}`;
    if (fs.existsSync(p)) {
      try { fs.unlinkSync(p); } catch {}
    }
  }
});

test('S9.10: Complete Gameplay Integration & Full-Season Release Gate', async (t) => {
  assert.equal(getCoreHash(), BASELINE_CORE_HASH);
  let saveId = '';
  let disposableSaveId = '';

  await t.test('1. Career creation, dashboard, infrastructure activeEffects, and safe career deletion', async () => {
    const club = await prisma.club.findFirst({ where: { competitionId: 'GB1' } });
    assert.ok(club);
    const c1 = await CareerService.createCareer({
      managerName: 'Release Gate Mgr',
      nationality: 'England',
      tacticalPhilosophy: 'GEGENPRESS',
      clubId: club.id,
    });
    const c2 = await CareerService.createCareer({
      managerName: 'Disposable Mgr',
      nationality: 'France',
      tacticalPhilosophy: 'BALANCED',
      clubId: club.id,
    });
    saveId = c1.saveId;
    disposableSaveId = c2.saveId;

    const dash = await DashboardService.getDashboardData(saveId);
    assert.ok(dash.standings.length >= 6);
    assert.ok(dash.progression);

    const infra = await InfrastructureService.getInfrastructureOverview(saveId);
    assert.ok(infra.activeEffects);

    const delRes = await CareerService.deleteCareer(disposableSaveId);
    assert.equal(delRes.deleted, true);
  });

  await t.test('2. Mandatory inbox decision blocks calendar until resolved, then advances to matchday', async () => {
    const loaded = await CareerService.loadCareerWorld(saveId);
    const cs = loaded.world.getOrHydrateCareerState({
      managerName: loaded.metadata.managerName,
      managerNationality: loaded.metadata.managerNationality,
      tacticalPhilosophy: loaded.metadata.tacticalPhilosophy as any,
      clubId: loaded.metadata.clubId,
    });
    const curDate = loaded.world.currentDate.toISOString().slice(0, 10);
    const msg = InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
      eventKey: 's910_mandatory_decision',
      category: 'BOARD_DECISION',
      date: curDate,
      title: 'Pre-Season Board Alignment',
      content: 'Confirm seasonal tactical targets.',
      decisionType: 'BOARD_DECISION',
      actionStatus: 'PENDING',
      mandatory: true,
      deadlineDate: '2099-12-31',
    })!;
    const saved = await CareerService.saveCareerWorld(saveId, loaded.world, loaded.metadata, loaded.version);

    const blocked = await CareerService.advanceCareerDay(saveId, saved.version, { mode: 'NEXT_MATCH' });
    assert.equal(blocked.daysAdvanced, 0);
    assert.equal(blocked.progression.status, 'DECISION_REQUIRED');

    const resolved = await InboxService.resolveDecision(saveId, msg.id, {
      action: 'ACKNOWLEDGE',
      expectedVersion: saved.version,
    });
    assert.equal(resolved.actionStatus, 'RESOLVED');

    const adv = await CareerService.advanceCareerDay(saveId, resolved.version, {
      mode: 'NEXT_MATCH',
      maxDaysAhead: 90,
      humanMatchPolicy: 'SKIP_HUMAN_FIXTURES',
    });
    assert.equal(adv.stoppedForHumanMatchday, true);
  });

  await t.test('3. Match preparation, interactive matchday, and post-match consequences', async () => {
    const next = await MatchdayService.getNextFixtureContext(saveId);
    assert.ok(next.hasFixture && next.fixture);

    const tactics = await TacticsService.getTactics(saveId);
    const slots = SquadSelector.getFormationSlots(tactics.formation);
    const prep = await MatchdayService.savePreparation(saveId, next.fixture.id, {
      formationId: tactics.formation,
      starters: slots.map((slot, i) => ({
        slotId: slot.slotId,
        playerId: tactics.starters[i].id,
        assignedPosition: slot.position,
        role: tactics.starters[i].role,
      })),
      substitutePlayerIds: tactics.substitutes.map((s) => s.id),
      captainId: tactics.captainId,
      viceCaptainId: tactics.viceCaptainId,
      setPieces: { penaltyTakerId: tactics.starters[10].id },
      teamInstructions: { ...tactics.tactics, counterAttack: true, buildUp: 'FAST_TRANSITION' },
    });
    assert.equal(prep.validationResults.valid, true);
    await MatchdayService.markPreparationReady(saveId, next.fixture.id, prep.version);

    const started = await InteractiveMatchService.startOrResumeSession(saveId, next.fixture.id);
    assert.equal(started.status, 'IN_PROGRESS');
    const tacUpd = await InteractiveMatchService.applyTactics(
      saveId,
      next.fixture.id,
      { mentality: 'ATTACKING', width: 'WIDE' },
      started.sessionVersion,
      's910-tac-1'
    );
    const completed = await InteractiveMatchService.completeMatch(
      saveId,
      next.fixture.id,
      tacUpd.sessionVersion,
      's910-comp-1'
    );
    assert.equal(completed.status, 'COMPLETED');

    const post = await PostMatchProcessingService.processPostMatch(saveId, next.fixture.id);
    assert.equal(post.record.status, 'COMPLETED');
  });

  await t.test('4. Full season completion & season rollover (2024/2025 -> 2025/2026) + DB integrity', async () => {
    const loaded = await CareerService.loadCareerWorld(saveId);
    const startSeason = loaded.world.currentSeason;
    let guard = 0;
    while (loaded.world.currentSeason === startSeason && guard < 400) {
      await loaded.world.advanceDay({ humanMatchPolicy: 'SIMULATE_ALL' });
      guard++;
    }
    assert.notEqual(loaded.world.currentSeason, startSeason, 'Expected season rollover to next season');

    const nextSeasonFixtures = loaded.world.fixtures.filter(
      (f) => f.status === 'SCHEDULED'
    );
    assert.ok(nextSeasonFixtures.length > 0, 'Expected scheduled next-season fixtures after rollover');

    const saved = await CareerService.saveCareerWorld(saveId, loaded.world, loaded.metadata, loaded.version);
    const reloaded = await CareerService.loadCareerWorld(saveId);
    assert.equal(reloaded.version, saved.version);
    assert.equal(reloaded.world.currentSeason, loaded.world.currentSeason);

    const integrity = await prisma.$queryRawUnsafe<Array<{ integrity_check: string }>>('PRAGMA integrity_check;');
    assert.equal(integrity[0]?.integrity_check, 'ok');
    assert.equal(getCoreHash(), BASELINE_CORE_HASH);
  });
});
