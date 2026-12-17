import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTestDatabase, cleanupTestDatabase } from '@fbm/db/testing';

const testDbPath = prepareTestDatabase({ workerId: `s11_persistence_crash_${Date.now()}` });

const {
  prisma,
  worldRepository,
  ConcurrencyConflictError,
  CorruptedSnapshotError,
} = await import('../src/server/db/client.ts');
const {
  FootballWorld,
  RoundRobinGenerator,
  SeasonCalendar,
  SqliteStorageAdapter,
} = await import('@fbm/engine');

test.after(async () => {
  await prisma.$disconnect();
  cleanupTestDatabase(testDbPath);
});

function createMiniWorld(seed: number) {
  const comp = {
    id: 'GB1', name: 'Premier League', code: 'PL', country: 'England',
    tier: 1, reputation: 90, format: 'LEAGUE' as const, teamsCount: 4,
    relegationSlots: 1, promotionSlots: 0, continentalSlots: 1, active: true,
  };
  const clubs = Array.from({ length: 4 }, (_, i) => ({
    id: `c_${i + 1}`, name: `Club ${i + 1}`, shortName: `C${i + 1}`,
    competitionId: 'GB1', reputation: 70 + i * 3,
    balanceEur: 20_000_000, transferBudgetEur: 8_000_000, weeklyWageBudgetEur: 400_000,
  }));
  const posList = ['GK', 'GK', 'CB', 'CB', 'LB', 'RB', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM'] as const;
  const players: any[] = [];
  for (const club of clubs) {
    for (let j = 0; j < posList.length; j++) {
      players.push({
        id: `${club.id}_p_${j + 1}`,
        name: `${club.shortName} P${j + 1}`,
        primaryPosition: posList[j],
        overallRating: 72 + (j % 8),
        potentialRating: 80,
        condition: 100,
        morale: 70,
        clubId: club.id,
        age: j === 14 ? 38 : 22 + (j % 8),
        dateOfBirth: j === 14 ? '1986-01-01' : `${2002 - (j % 8)}-05-12`,
        wageWeeklyEur: 8000,
        attributes: {
          ballControl: 70, crossing: 70, curve: 70, dribbling: 70, finishing: 70,
          freeKickAccuracy: 70, headingAccuracy: 70, longPassing: 70, longShots: 70,
          marking: 70, penalties: 70, shortPassing: 70, shotPower: 70,
          slidingTackle: 70, standingTackle: 70, volleys: 70,
          aggression: 65, anticipation: 70, composure: 70, concentration: 70,
          decisions: 70, determination: 74, flair: 70, leadership: 65,
          offTheBall: 70, positioning: 70, teamwork: 74, vision: 70,
          workRateAttacking: 70, workRateDefending: 70,
          acceleration: 70, agility: 70, balance: 70, jumpingReach: 70,
          naturalFitness: 74, pace: 70, stamina: 74, strength: 70,
          gkDiving: posList[j] === 'GK' ? 74 : 10, gkHandling: posList[j] === 'GK' ? 74 : 10,
          gkKicking: posList[j] === 'GK' ? 70 : 10, gkPositioning: posList[j] === 'GK' ? 74 : 10,
          gkReflexes: posList[j] === 'GK' ? 74 : 10, gkOneOnOnes: posList[j] === 'GK' ? 72 : 10,
          injuryProneness: 20, consistency: 72, bigMatchTemperament: 70,
          controversy: 20, ambition: 70, loyalty: 70,
        },
      });
    }
  }
  const calendar = new SeasonCalendar();
  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin(
    'GB1', '2024/2025', clubs.map((c) => c.id), calendar, { seed }
  );
  return new FootballWorld([comp], clubs, players, fixtures, {
    seed,
    initialDate: new Date(Date.UTC(2024, 7, 1)),
    initialSeason: '2024/2025',
    initializationProfile: 'autonomous',
  });
}

test('S11.2/S11.3/S11.4 & S11.8: v3.0.0 chunked manifest save/load, active eviction, archive queries, log bounding, and crash recovery', async (t) => {
  await t.test('v3.0.0 chunked manifest save/load, active eviction, archive queries, and manager log bounding', async () => {
  const saveId = `s11_v3_${Date.now()}`;
  const world = createMiniWorld(1337);
  const adapter = new SqliteStorageAdapter(worldRepository, saveId);

  // Mark one player retired (terminating contract as applySeasonTransitionLifecycles does) to verify archive-then-evict
  const retiringPlayer = world.players.find((p) => p.id === 'c_1_p_15')!;
  retiringPlayer.isRetired = true;
  retiringPlayer.retiredAt = '2024-08-01';
  retiringPlayer.clubId = undefined;
  world.transferMarket.contracts.terminateContract('c_1_p_15');

  // Log 40 routine AI decisions and 2 milestone decisions on manager c_1
  const mgr = world.getManager('c_1')!;
  for (let i = 0; i < 40; i++) {
    mgr.logDecision(`Formation 4-3-3 selected tick ${i}`, 'ROUTINE_AI');
  }
  mgr.logDecision('Appointed manager of Club 1', 'MILESTONE');
  mgr.logDecision('Won opening match', 'HUMAN');
  assert.equal(mgr.routineAiBuffer.length, 25, 'Routine AI decision buffer must stay bounded at 25');
  assert.equal(mgr.decisionLog.length, 2, 'Milestone/human decision log must preserve meaningful events');
  assert.equal(mgr.decisionSummary.totalDecisions, 42);

  // Simulate 10 days + save v1 (chunked v3.0.0)
  for (let d = 0; d < 10; d++) {
    await world.advanceDay();
  }
  await world.saveWorld(adapter);
  assert.equal(adapter.getCurrentVersion(), 1);

  // Verify retired player was evicted from active memory ONLY after durable commit
  assert.equal(world.players.some((p) => p.id === 'c_1_p_15'), false, 'Archived retired player should be evicted from active memory');
  const archivedPlayer = await worldRepository.getArchivedPlayer(saveId, 'c_1_p_15');
  assert.ok(archivedPlayer, 'Evicted retired player must be retrievable from career_player_archives');
  assert.equal(archivedPlayer.name, retiringPlayer.name);

  // Verify v3.0.0 manifest & chunks in SQLite
  const rawSave = await prisma.$queryRawUnsafe<Array<{ payload_json: string }>>(
    `SELECT payload_json FROM save_games WHERE id = ?`,
    saveId
  );
  assert.ok(rawSave[0].payload_json.startsWith('{"version":"3.0.0","manifestVersion":1'));

  // Reload into fresh FootballWorld and verify parity
  const restored = new FootballWorld([], [], [], [], { seed: 1 });
  await restored.loadWorld(adapter);
  assert.equal(restored.currentSeason, world.currentSeason);
  assert.equal(restored.players.length, world.players.length);
  assert.equal(restored.getManager('c_1')!.decisionSummary.totalDecisions, 42);
  });

  await t.test('Crash recovery, CAS conflict, chunk corruption detection, and safe GC', async () => {
  const saveId = `s11_crash_${Date.now()}`;
  const world = createMiniWorld(4242);
  const adapter = new SqliteStorageAdapter(worldRepository, saveId);
  await world.saveWorld(adapter);
  assert.equal(adapter.getCurrentVersion(), 1);

  // 1. Stale CAS version must reject and leave v1 intact
  await assert.rejects(
    async () => {
      const { state, archive } = world.serializeActiveWorld();
      await worldRepository.saveWorldWithArchive({
        id: saveId,
        name: 'Stale',
        season: state.calendar.currentSeason,
        currentDate: state.calendar.currentDate,
        payloadJson: '',
        expectedVersion: 99,
        baseMeta: { version: '3.0.0', seed: state.seed, calendar: state.calendar },
        slices: [{ sliceKey: 'clubs', chunkHash: 'abc', payloadJson: '[]', uncompressedBytes: 2 }],
        archive,
      });
    },
    (err: any) => err instanceof ConcurrencyConflictError
  );

  // 2. Corrupted chunk payload must throw CorruptedSnapshotError on load (never silent partial load)
  const manifestChunks = await prisma.$queryRawUnsafe<Array<{ chunk_hash: string }>>(
    `SELECT chunk_hash FROM save_world_manifest_chunks WHERE career_id = ? AND version = 1 LIMIT 1`,
    saveId
  );
  assert.equal(manifestChunks.length, 1);
  const targetHash = manifestChunks[0].chunk_hash;
  await prisma.$executeRawUnsafe(
    `UPDATE save_world_chunks SET encoding = 'raw', payload_blob = X'7B7D' WHERE chunk_hash = ?`,
    targetHash
  );

  const corruptedLoader = new SqliteStorageAdapter(worldRepository, saveId);
  await assert.rejects(
    async () => {
      await corruptedLoader.load();
    },
    (err: any) => err instanceof CorruptedSnapshotError
  );

  // 3. Safe GC preserves referenced chunks and deletes only unreferenced orphans
  await prisma.$executeRawUnsafe(
    `INSERT OR IGNORE INTO save_world_chunks (chunk_hash, category, encoding, uncompressed_bytes, encoded_bytes, payload_blob)
     VALUES ('orphan_hash_123', 'test', 'raw', 2, 2, X'7B7D')`
  );
  const gcRes = await worldRepository.gcOrphanedChunks();
  assert.ok(gcRes.deletedChunks >= 1);
  const stillReferenced = await prisma.$queryRawUnsafe<Array<{ c: number }>>(
    `SELECT COUNT(*) as c FROM save_world_chunks WHERE chunk_hash = ?`,
    targetHash
  );
  assert.equal(Number(stillReferenced[0].c), 1, 'Referenced chunk must never be deleted by GC');
  });
});
