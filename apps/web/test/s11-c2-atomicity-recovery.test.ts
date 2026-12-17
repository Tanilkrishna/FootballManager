import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTestDatabase, cleanupTestDatabase } from '@fbm/db/testing';

const testDbPath = prepareTestDatabase({ workerId: `s11_c2_atomicity_${Date.now()}` });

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
        age: 22 + (j % 8),
        dateOfBirth: `${2002 - (j % 8)}-05-12`,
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

test('S11.C2: Uncommitted STAGED generations are invisible to all archive readers, and failed writes never block retries', async () => {
  const saveId = `s11_c2_${Date.now()}`;
  const world = createMiniWorld(1337);
  const adapter = new SqliteStorageAdapter(worldRepository, saveId);
  await world.saveWorld(adapter);

  // Simulate an interrupted/abandoned STAGED generation with archive rows
  const stagedGen = `gen_abandoned_${Date.now()}`;
  await prisma.$executeRawUnsafe(
    `INSERT INTO save_generations (career_id, generation_id, expected_version, status) VALUES (?, ?, 1, 'STAGED')`,
    saveId,
    stagedGen
  );
  await worldRepository.writeArchiveDeltaInTx(
    prisma,
    saveId,
    {
      fixtureEvents: [{
        fixtureId: 'fix_staged_only',
        competitionId: 'GB1',
        season: '2024/2025',
        scheduledDate: '2024-09-01',
        homeClubId: 'c_1',
        awayClubId: 'c_2',
        homeScore: 1,
        awayScore: 0,
        matchEventsJson: '[]',
      }],
      transactions: [{
        txId: 'tx_staged_only',
        clubId: 'c_1',
        txType: 'PRIZE_MONEY',
        amountEur: 100_000,
        txDate: '2024-09-01',
        season: '2024/2025',
        description: 'Uncommitted staged tx',
        payloadJson: '{"id":"tx_staged_only"}',
      }],
      players: [{
        playerId: 'p_staged_only',
        recordType: 'RETIRED_PLAYER',
        name: 'Staged Only Player',
        clubId: 'c_1',
        primaryPosition: 'ST',
        overallRating: 75,
        potentialRating: 75,
        payloadJson: '{"id":"p_staged_only"}',
      }],
      managerLogs: [{
        managerId: 'mgr_1',
        clubId: 'c_1',
        seqIndex: 999,
        entryText: 'Uncommitted staged log',
      }],
    },
    stagedGen
  );

  // Verify ALL archive readers exclude uncommitted STAGED rows
  assert.equal(await worldRepository.getArchivedFixtureEvents(saveId, 'fix_staged_only'), null);
  assert.equal((await worldRepository.queryArchivedFixtures(saveId, { season: '2024/2025' })).some((f) => f.fixtureId === 'fix_staged_only'), false);
  assert.equal((await worldRepository.queryArchivedTransactions(saveId, { clubId: 'c_1' })).some((t) => t.txId === 'tx_staged_only'), false);
  assert.equal(await worldRepository.getArchivedPlayer(saveId, 'p_staged_only'), null);
  assert.equal((await worldRepository.getArchivedManagerLogs(saveId, 'mgr_1')).some((l) => l.seqIndex === 999), false);

  const statsDuringStaged = await worldRepository.getCareerStorageStats(saveId);
  assert.equal(statsDuringStaged.fixtureArchiveCount, 0);
  assert.equal(statsDuringStaged.transactionArchiveCount, 0);

  // Now retry committing the SAME fixture/tx/player IDs in a valid saveWorldWithArchive call:
  // Abandoned STAGED rows must NOT trigger ArchiveConflictError!
  const retryRes = await worldRepository.saveWorldWithArchive({
    id: saveId,
    name: 'Retry Save',
    season: '2024/2025',
    currentDate: '2024-09-02',
    payloadJson: JSON.stringify({ version: '2.0.0' }),
    expectedVersion: 1,
    archive: {
      fixtureEvents: [{
        fixtureId: 'fix_staged_only',
        competitionId: 'GB1',
        season: '2024/2025',
        scheduledDate: '2024-09-01',
        homeClubId: 'c_1',
        awayClubId: 'c_2',
        homeScore: 2,
        awayScore: 1,
        matchEventsJson: '[{"minute":10}]',
      }],
      transactions: [{
        txId: 'tx_staged_only',
        clubId: 'c_1',
        txType: 'PRIZE_MONEY',
        amountEur: 150_000,
        txDate: '2024-09-01',
        season: '2024/2025',
        description: 'Committed retry tx',
        payloadJson: '{"id":"tx_staged_only","amount":150000}',
      }],
    },
  });
  assert.equal(retryRes.version, 2);

  // Verify committed retry is now visible with the new content
  const visibleFix = await worldRepository.getArchivedFixtureEvents(saveId, 'fix_staged_only');
  assert.ok(visibleFix);
  assert.equal(visibleFix.homeScore, 2);

  // Verify competing writer with stale version 1 fails without corrupting version 2
  const adapterStale = new SqliteStorageAdapter(worldRepository, saveId);
  await adapterStale.load(); // loads v2
  // Simulate concurrent writer advancing to v3
  await worldRepository.saveWorldSnapshot(saveId, 'V3', '2024/2025', '2024-09-03', JSON.stringify({ version: '2.0.0' }), 2);
  await assert.rejects(
    async () => {
      await world.saveWorld(adapterStale);
    },
    (err: any) => err instanceof ConcurrencyConflictError
  );
});
