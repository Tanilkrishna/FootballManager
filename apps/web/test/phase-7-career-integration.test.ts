process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PrismaClient, SqliteWorldRepository } from '@fbm/db';
import { prepareTestDatabase, findRepoRoot } from '@fbm/db/testing';
import { JobMarketEngine } from '@fbm/engine';
import { prisma, worldRepository } from '../src/server/db/client.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { DashboardService } from '../src/server/services/dashboard.service.ts';
import { ManagerCareerService } from '../src/server/services/manager-career.service.ts';
import { BoardService } from '../src/server/services/board.service.ts';
import { JobMarketService } from '../src/server/services/job-market.service.ts';
import { InboxService } from '../src/server/services/inbox.service.ts';
import { InteractiveMatchService } from '../src/server/services/interactive-match.service.ts';
import { MatchdayService } from '../src/server/services/matchday.service.ts';

test('PHASE 7 — Career Management Integration, Cross-Connection Concurrency & Legacy Hydration', async (t) => {
  prepareTestDatabase();
  const createdSaveIds: string[] = [];

  t.after(async () => {
    for (const sid of createdSaveIds) {
      await worldRepository.deletePostMatchProcessing(sid).catch(() => {});
      await worldRepository.deleteMatchSessions(sid).catch(() => {});
      await worldRepository.deleteMatchSimulations(sid).catch(() => {});
      await worldRepository.deleteMatchPreparations(sid).catch(() => {});
      await worldRepository.deleteSaveGame(sid).catch(() => {});
    }
  });

  await t.test('1. Full Managerial Lifecycle: Resign -> Unemployed Advance -> Apply/Negotiate -> Atomic Club Switch -> World Continuity -> Retire', async () => {
    const clubs = await prisma.club.findMany({
      where: { competition: { format: 'LEAGUE', active: true } },
      take: 2,
      select: { id: true, name: true, competitionId: true, reputation: true },
    });
    assert.strictEqual(clubs.length, 2);

    const created = await CareerService.createCareer({
      managerName: 'Phase7 Integration Boss',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: clubs[0].id,
    });
    const saveId = created.saveId;
    createdSaveIds.push(saveId);

    const prof1 = await ManagerCareerService.getManagerProfile(saveId);
    assert.strictEqual(prof1.humanManager.employmentStatus, 'EMPLOYED');
    assert.strictEqual(prof1.humanManager.currentClubId, clubs[0].id);

    const board1 = await BoardService.getBoardState(saveId);
    assert.ok(board1.boardState && board1.boardState.objectives.length >= 2);

    // Resign -> UNEMPLOYED
    const res = await ManagerCareerService.resign(saveId);
    assert.strictEqual(res.employmentStatus, 'UNEMPLOYED');

    const unempDash = await DashboardService.getDashboardData(saveId);
    assert.strictEqual(unempDash.club, null);
    assert.strictEqual(unempDash.careerSummary?.employmentStatus, 'UNEMPLOYED');

    // Advance day while unemployed
    const adv = await CareerService.advanceCareerDay(saveId);
    assert.strictEqual(adv.success, true);

    // Seed vacancy at clubs[1] and apply -> negotiate -> accept & switch
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const cs = world.careerState!;
    cs.humanManager.reputation = 85;
    const comp = world.competitions.find((c) => c.id === clubs[1].competitionId);
    const targetClub = world.clubs.find((c) => c.id === clubs[1].id)!;
    const vac = JobMarketEngine.openVacancy({
      vacancies: cs.jobMarket.vacancies,
      club: targetClub,
      competitionName: comp?.name || targetClub.competitionId,
      reason: 'SACKED',
      openedDate: world.currentDate.toISOString().slice(0, 10),
    });
    await CareerService.saveCareerWorld(saveId, world, metadata, version);

    const appRes = await JobMarketService.applyToVacancy(saveId, vac.id);
    assert.ok(appRes.offer);

    const negRes = await JobMarketService.respondToOffer(saveId, appRes.offer!.id, 'COUNTER', {
      requestedWeeklyWageEur: vac.offeredWeeklyWageMax,
      requestedDurationYears: 3,
    });
    assert.strictEqual(negRes.outcome, 'ACCEPTED_TERMS');

    const accRes = await JobMarketService.respondToOffer(saveId, appRes.offer!.id, 'ACCEPT');
    assert.strictEqual(accRes.newClubId, clubs[1].id);
    assert.strictEqual(accRes.employmentStatus, 'EMPLOYED');

    // Verify world continuity: same saveId, old club AI-managed, new club human-managed, 2 stints
    const reloaded = await CareerService.loadCareerWorld(saveId);
    assert.strictEqual(reloaded.world.isHumanControlled(clubs[0].id), false);
    assert.strictEqual(reloaded.world.isHumanControlled(clubs[1].id), true);
    assert.ok(reloaded.world.getManager(clubs[0].id));
    assert.strictEqual(reloaded.world.careerState!.careerHistory.length, 2);

    // Inbox markRead
    const inbox = await InboxService.getInbox(saveId);
    assert.ok(inbox.messages.length >= 2);
    await InboxService.markRead(saveId, 'ALL');
    const inboxAfter = await InboxService.getInbox(saveId);
    assert.strictEqual(inboxAfter.unreadCount, 0);

    // Retire -> terminal state
    const retRes = await ManagerCareerService.retire(saveId);
    assert.strictEqual(retRes.employmentStatus, 'RETIRED');
    await assert.rejects(() => JobMarketService.applyToVacancy(saveId, vac.id), /ManagerRetired/);
  });

  await t.test('2. Cross-Connection Concurrency & Match Lifecycle Gate: Active session blocks resignation/switch across connections', async () => {
    const sched = await prisma.fixture.findFirst({
      where: { status: 'SCHEDULED', competition: { format: 'LEAGUE', active: true } },
      select: { homeClubId: true },
    });
    assert.ok(sched);

    const created = await CareerService.createCareer({
      managerName: 'Concurrency Guard Boss',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: sched.homeClubId,
    });
    const saveId = created.saveId;
    createdSaveIds.push(saveId);

    const nextCtx = await MatchdayService.getNextFixtureContext(saveId);
    const fixtureId = nextCtx.fixture!.id;
    const prep = await MatchdayService.getPreparation(saveId, fixtureId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const fixObj = world.fixtures.find((f) => f.id === fixtureId)!;
    const clubPlayers = world.players.filter((p) => p.clubId === sched.homeClubId);
    const reg = world.transferMarket.registrations.autoRegisterSquad(fixObj.competitionId, world.currentSeason, sched.homeClubId, clubPlayers);
    for (const s of prep.startingXI) {
      if (s.playerId && !reg.registeredPlayerIds.includes(s.playerId) && !reg.under21PlayerIds.includes(s.playerId)) reg.registeredPlayerIds.push(s.playerId);
    }
    for (const subId of prep.substitutePlayerIds) {
      if (!reg.registeredPlayerIds.includes(subId) && !reg.under21PlayerIds.includes(subId)) reg.registeredPlayerIds.push(subId);
    }
    await CareerService.saveCareerWorld(saveId, world, metadata, version);
    await MatchdayService.markPreparationReady(saveId, fixtureId, prep.version);

    // Start interactive match session -> blocks resignation at DB transaction level
    await InteractiveMatchService.startOrResumeSession(saveId, fixtureId);
    await assert.rejects(() => ManagerCareerService.resign(saveId), /ActiveMatchSessionPending/);

    // Independent connection checks commitCareerEmploymentMutationTx also rejects
    const dbUrl = process.env.DATABASE_URL || 'file:./data/fbm_test.db';
    const prismaB = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    const repoB = new SqliteWorldRepository(prismaB);
    try {
      const snap = await repoB.loadWorldSnapshotWithMeta(saveId);
      assert.ok(snap);
      await assert.rejects(
        () =>
          repoB.commitCareerEmploymentMutationTx({
            saveId,
            name: 'Race Attempt',
            season: '2024/2025',
            currentDate: '2024-08-17',
            payloadJson: snap.payload_json,
            expectedVersion: snap.version,
          }),
        /ActiveMatchSessionPending/
      );

      // Clear interactive session, acquire IN_PROGRESS batch simulation lock, and verify BatchSimulationInProgress blocks employment mutation
      await worldRepository.deleteMatchSessions(saveId, fixtureId);
      const lockStatus = await worldRepository.acquireSimulationLock({
        id: `sim-batch-guard-${Date.now()}`,
        careerId: saveId,
        fixtureId,
        homeClubId: sched.homeClubId,
        awayClubId: fixObj.awayClubId,
        seed: 777,
        engineVersion: '1.0.0-matchsim',
        inputFingerprint: 'fp-batch-guard',
      });
      assert.strictEqual(lockStatus, 'ACQUIRED');
      await assert.rejects(
        () =>
          repoB.commitCareerEmploymentMutationTx({
            saveId,
            name: 'Batch Race Attempt',
            season: '2024/2025',
            currentDate: '2024-08-17',
            payloadJson: snap.payload_json,
            expectedVersion: snap.version,
          }),
        /BatchSimulationInProgress/
      );
    } finally {
      await repoB.disconnect().catch(() => {});
    }
  });

  await t.test('3. Legacy 219-Save Hydration Compatibility on Isolated Copy of fbm_core.db', async () => {
    const repoRoot = findRepoRoot();
    const coreDbPath = path.resolve(repoRoot, 'data/fbm_core.db');
    const tempDbPath = path.join(os.tmpdir(), `fbm_phase7_legacy_${Date.now()}.db`);
    fs.copyFileSync(coreDbPath, tempDbPath);
    const tempUrl = `file:${tempDbPath.replace(/\\/g, '/')}`;
    const legacyPrisma = new PrismaClient({ datasources: { db: { url: tempUrl } } });
    const legacyRepo = new SqliteWorldRepository(legacyPrisma);

    try {
      const saves = await legacyPrisma.$queryRawUnsafe<Array<{ id: string }>>(`SELECT id FROM save_games LIMIT 3`);
      assert.ok(saves.length > 0);
      for (const s of saves) {
        const snap = await legacyRepo.loadWorldSnapshotWithMeta(s.id);
        assert.ok(snap);
        const parsed = JSON.parse(snap.payload_json);
        const { FootballWorld } = await import('@fbm/engine');
        const w = new FootballWorld(parsed.competitions, parsed.clubs, parsed.players, parsed.fixtures, {
          seed: parsed.seed,
          initialDate: new Date(parsed.calendar.currentDate),
          initialSeason: parsed.calendar.currentSeason,
          humanClubs: parsed.humanClubs,
        });
        await w.loadWorld({ save: async () => {}, load: async () => parsed });
        const cs1 = w.getOrHydrateCareerState({
          managerName: parsed.careerMetadata?.managerName || 'Legacy Manager',
          managerNationality: parsed.careerMetadata?.managerNationality || 'England',
          tacticalPhilosophy: parsed.careerMetadata?.tacticalPhilosophy || 'BALANCED',
          clubId: parsed.careerMetadata?.clubId || parsed.humanClubs?.[0] || null,
        });
        assert.strictEqual(cs1.achievements.length, 0, 'Must not fabricate trophies for legacy saves');
        assert.strictEqual(cs1.humanManager.isSimulated, true);
      }
    } finally {
      await legacyRepo.disconnect().catch(() => {});
      if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
    }
  });
});
