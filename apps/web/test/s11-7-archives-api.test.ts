import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTestDatabase, cleanupTestDatabase } from '@fbm/db/testing';

const testDbPath = prepareTestDatabase({ workerId: `s11_7_api_${Date.now()}` });

const { prisma, worldRepository } = await import('../src/server/db/client.ts');
const { ArchivesService } = await import('../src/server/services/archives.service.ts');

test.after(async () => {
  await prisma.$disconnect();
  cleanupTestDatabase(testDbPath);
});

test('S11.7: Paginated ArchivesService returns bounded fixtures, players, transactions, and storage stats', async () => {
  const saveId = `s11_api_arch_${Date.now()}`;
  await worldRepository.saveWorldWithArchive({
    id: saveId,
    name: 'Archive API Test',
    season: '2025/2026',
    currentDate: '2025-07-02',
    payloadJson: JSON.stringify({ version: '2.0.0' }),
    archive: {
      fixtureEvents: [
        {
          fixtureId: 'fix_1',
          competitionId: 'GB1',
          season: '2024/2025',
          scheduledDate: '2024-09-01',
          homeClubId: 'c1',
          awayClubId: 'c2',
          homeScore: 2,
          awayScore: 1,
          matchEventsJson: JSON.stringify([{ minute: 12, type: 'GOAL' }]),
        },
        {
          fixtureId: 'fix_2',
          competitionId: 'GB1',
          season: '2024/2025',
          scheduledDate: '2024-09-08',
          homeClubId: 'c2',
          awayClubId: 'c1',
          homeScore: 0,
          awayScore: 0,
          matchEventsJson: JSON.stringify([]),
        },
      ],
      players: [
        {
          playerId: 'ret_1',
          recordType: 'RETIRED_PLAYER',
          name: 'Retired Legend',
          clubId: 'c1',
          primaryPosition: 'ST',
          overallRating: 82,
          potentialRating: 85,
          retiredAt: '2025-06-30',
          payloadJson: JSON.stringify({ id: 'ret_1', name: 'Retired Legend' }),
        },
      ],
      transactions: [
        {
          txId: 'tx_1',
          clubId: 'c1',
          txType: 'PRIZE_MONEY',
          amountEur: 5_000_000,
          txDate: '2025-06-01',
          season: '2024/2025',
          description: 'League prize',
          payloadJson: JSON.stringify({ id: 'tx_1', amountEur: 5_000_000 }),
        },
      ],
    },
  });

  const bodyFix = await ArchivesService.query(saveId, {
    type: 'fixtures',
    season: '2024/2025',
    limit: 1,
    offset: 0,
  });
  assert.equal(bodyFix.count, 1);
  assert.equal((bodyFix.items![0] as any).fixtureId, 'fix_2');

  const bodyPl = await ArchivesService.query(saveId, { type: 'players', limit: 10 });
  assert.equal(bodyPl.count, 1);
  assert.equal((bodyPl.items![0] as any).playerId, 'ret_1');

  const bodyTx = await ArchivesService.query(saveId, { type: 'transactions', clubId: 'c1' });
  assert.equal(bodyTx.count, 1);
  assert.equal((bodyTx.items![0] as any).txId, 'tx_1');

  const bodyStats = await ArchivesService.query(saveId, { type: 'stats' });
  assert.equal(bodyStats.stats!.fixtureArchiveCount, 2);
  assert.equal(bodyStats.stats!.transactionArchiveCount, 1);
});
