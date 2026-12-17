import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ArchiveConflictError,
  ConcurrencyConflictError,
  PrismaClient,
  SqliteWorldRepository,
} from '../../db/dist/index.js';
import { cleanupTestDatabase, prepareTestDatabase } from '../../db/dist/testing.js';
import { FootballWorld, SqliteStorageAdapter } from '../dist/index.js';
import type { SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

const WORKER_IDS: string[] = [];

function makeTempDb(label: string): string {
  const workerId = `s8_final_${label}_${Date.now()}`;
  WORKER_IDS.push(workerId);
  return prepareTestDatabase({ workerId });
}

test.after(() => {
  for (const id of WORKER_IDS) {
    try {
      cleanupTestDatabase(id);
    } catch {
      // ignore Windows handle cleanup
    }
  }
});

test('S8-FINAL-1: Concurrent writers with same expectedVersion preserve committed-generation atomicity', async () => {
  const url = makeTempDb('concurrent');
  process.env.DATABASE_URL = url;
  const prismaA = new PrismaClient({ datasources: { db: { url } } });
  const prismaB = new PrismaClient({ datasources: { db: { url } } });
  const repoA = new SqliteWorldRepository(prismaA);
  const repoB = new SqliteWorldRepository(prismaB);

  const careerId = `s8_final_conc_${Date.now()}`;
  await repoA.saveWorldWithArchive({
    id: careerId,
    name: 'Concurrent Test',
    season: '2024/2025',
    currentDate: '2024-08-01',
    payloadJson: JSON.stringify({ step: 1 }),
    archive: {},
  });

  // Writer A and Writer B both race at expectedVersion = 1 with disjoint archives
  const pA = repoA.saveWorldWithArchive({
    id: careerId,
    name: 'Concurrent Test',
    season: '2024/2025',
    currentDate: '2024-08-02',
    payloadJson: JSON.stringify({ step: 'A' }),
    expectedVersion: 1,
    archive: {
      fixtureEvents: [
        {
          fixtureId: 'fix_A',
          competitionId: 'GB1',
          season: '2024/2025',
          scheduledDate: '2024-08-02',
          homeClubId: 'c1',
          awayClubId: 'c2',
          homeScore: 1,
          awayScore: 0,
          matchEventsJson: '[]',
        },
      ],
      players: [
        {
          playerId: 'p_A',
          recordType: 'RETIRED_PLAYER',
          name: 'Player A',
          clubId: null,
          primaryPosition: 'CM',
          overallRating: 75,
          potentialRating: 75,
          payloadJson: JSON.stringify({ id: 'p_A', name: 'Player A' }),
        },
      ],
      financialIdempotency: [
        { eventCategory: 'SPONSORSHIP', eventKey: 'c1_2024-08_A', clubId: 'c1', txId: 'tx_A', amountEur: 100000 },
      ],
    },
  });

  const pB = repoB.saveWorldWithArchive({
    id: careerId,
    name: 'Concurrent Test',
    season: '2024/2025',
    currentDate: '2024-08-02',
    payloadJson: JSON.stringify({ step: 'B' }),
    expectedVersion: 1,
    archive: {
      fixtureEvents: [
        {
          fixtureId: 'fix_B',
          competitionId: 'GB1',
          season: '2024/2025',
          scheduledDate: '2024-08-02',
          homeClubId: 'c3',
          awayClubId: 'c4',
          homeScore: 2,
          awayScore: 2,
          matchEventsJson: '[]',
        },
      ],
      players: [
        {
          playerId: 'p_B',
          recordType: 'RETIRED_PLAYER',
          name: 'Player B',
          clubId: null,
          primaryPosition: 'ST',
          overallRating: 78,
          potentialRating: 78,
          payloadJson: JSON.stringify({ id: 'p_B', name: 'Player B' }),
        },
      ],
      financialIdempotency: [
        { eventCategory: 'SPONSORSHIP', eventKey: 'c3_2024-08_B', clubId: 'c3', txId: 'tx_B', amountEur: 200000 },
      ],
    },
  });

  const results = await Promise.allSettled([pA, pB]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1, 'Exactly one concurrent writer must succeed');
  assert.equal(rejected.length, 1, 'Exactly one concurrent writer must fail');
  assert.ok((rejected[0] as PromiseRejectedResult).reason instanceof ConcurrencyConflictError);

  const meta = await repoA.loadWorldSnapshotWithMeta(careerId);
  assert.ok(meta && meta.version === 2);
  const winner = JSON.parse(meta.payload_json).step;
  const loser = winner === 'A' ? 'B' : 'A';

  assert.ok(await repoA.getArchivedFixtureEvents(careerId, `fix_${winner}`), 'Winner fixture must be visible');
  assert.equal(await repoA.getArchivedFixtureEvents(careerId, `fix_${loser}`), null, 'Loser fixture must NOT be visible');
  assert.ok(await repoA.getArchivedPlayer(careerId, `p_${winner}`), 'Winner player must be visible');
  assert.equal(await repoA.getArchivedPlayer(careerId, `p_${loser}`), null, 'Loser player must NOT be visible');

  const keys = await repoA.getFinancialIdempotencyKeys(careerId);
  assert.ok(keys.some((k) => k.endsWith(`_${winner}`)), 'Winner idempotency key must be visible');
  assert.ok(!keys.some((k) => k.endsWith(`_${loser}`)), 'Loser idempotency key must NOT be visible');

  await prismaA.$disconnect();
  await prismaB.$disconnect();
});

test('S8-FINAL-2: Interrupted STAGED generation is invisible to readers and safely recovered on retry', async () => {
  const url = makeTempDb('crash_recovery');
  process.env.DATABASE_URL = url;
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const repo = new SqliteWorldRepository(prisma);
  const careerId = `s8_final_crash_${Date.now()}`;

  await repo.saveWorldWithArchive({
    id: careerId,
    name: 'Crash Recovery Test',
    season: '2024/2025',
    currentDate: '2024-08-01',
    payloadJson: JSON.stringify({ step: 1 }),
    archive: {},
  });

  // Simulate process crash after staging archive rows but before final CAS commit
  const crashedGenId = 'gen_crashed_123';
  await prisma.$executeRawUnsafe(
    `INSERT INTO save_generations (career_id, generation_id, expected_version, status) VALUES (?, ?, 1, 'STAGED')`,
    careerId,
    crashedGenId
  );
  await prisma.$executeRawUnsafe(
    `INSERT INTO career_fixture_archives (career_id, fixture_id, competition_id, season, scheduled_date, home_club_id, away_club_id, home_score, away_score, match_events_json, generation_id)
     VALUES (?, 'fix_crash', 'GB1', '2024/2025', '2024-08-05', 'c1', 'c2', 0, 0, '[]', ?)`,
    careerId,
    crashedGenId
  );
  await prisma.$executeRawUnsafe(
    `INSERT INTO career_player_archives (career_id, player_id, record_type, name, club_id, primary_position, overall_rating, potential_rating, payload_json, generation_id)
     VALUES (?, 'p_crash', 'RETIRED_PLAYER', 'Crashed Player', NULL, 'GK', 70, 70, '{"id":"p_crash"}', ?)`,
    careerId,
    crashedGenId
  );
  await prisma.$executeRawUnsafe(
    `INSERT INTO career_financial_idempotency (career_id, event_category, event_key, club_id, tx_id, amount_eur, generation_id)
     VALUES (?, 'SPONSORSHIP', 'c1_2024-08', 'c1', 'tx_crash', 50000, ?)`,
    careerId,
    crashedGenId
  );

  // Verify uncommitted STAGED rows are 100% invisible to all readers
  assert.equal(await repo.getArchivedFixtureEvents(careerId, 'fix_crash'), null, 'STAGED fixture must be invisible');
  assert.equal(await repo.getArchivedPlayer(careerId, 'p_crash'), null, 'STAGED player must be invisible');
  assert.equal(
    await repo.hasFinancialIdempotencyKey(careerId, 'SPONSORSHIP', 'c1_2024-08'),
    false,
    'STAGED idempotency key must not suppress future legitimate payment'
  );

  // Reload & retry at expectedVersion = 1 with updated payload -> must succeed cleanly
  const v2 = await repo.saveWorldWithArchive({
    id: careerId,
    name: 'Crash Recovery Test',
    season: '2024/2025',
    currentDate: '2024-08-05',
    payloadJson: JSON.stringify({ step: 2 }),
    expectedVersion: 1,
    archive: {
      fixtureEvents: [
        {
          fixtureId: 'fix_crash',
          competitionId: 'GB1',
          season: '2024/2025',
          scheduledDate: '2024-08-05',
          homeClubId: 'c1',
          awayClubId: 'c2',
          homeScore: 3,
          awayScore: 1,
          matchEventsJson: '[{"minute":12,"type":"GOAL"}]',
        },
      ],
    },
  });
  assert.equal(v2.version, 2);
  const committedFix = await repo.getArchivedFixtureEvents(careerId, 'fix_crash');
  assert.ok(committedFix && committedFix.homeScore === 3, 'Retry must overwrite stale STAGED row and commit cleanly');

  await prisma.$disconnect();
});

test('S8-FINAL-3: ArchiveConflictError on COMMITTED row leaves save_games untouched and cleans up STAGED rows', async () => {
  const url = makeTempDb('conflict_cleanup');
  process.env.DATABASE_URL = url;
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const repo = new SqliteWorldRepository(prisma);
  const careerId = `s8_final_conf_${Date.now()}`;

  await repo.saveWorldWithArchive({
    id: careerId,
    name: 'Conflict Cleanup',
    season: '2024/2025',
    currentDate: '2024-08-01',
    payloadJson: JSON.stringify({ step: 1 }),
    archive: {
      fixtureEvents: [
        {
          fixtureId: 'fix_1',
          competitionId: 'GB1',
          season: '2024/2025',
          scheduledDate: '2024-08-01',
          homeClubId: 'c1',
          awayClubId: 'c2',
          homeScore: 1,
          awayScore: 1,
          matchEventsJson: '[]',
        },
      ],
    },
  });

  await assert.rejects(
    () =>
      repo.saveWorldWithArchive({
        id: careerId,
        name: 'Conflict Cleanup',
        season: '2024/2025',
        currentDate: '2024-08-02',
        payloadJson: JSON.stringify({ step: 2 }),
        expectedVersion: 1,
        archive: {
          players: [
            {
              playerId: 'p_rejected',
              recordType: 'RETIRED_PLAYER',
              name: 'Rejected',
              clubId: null,
              primaryPosition: 'CM',
              overallRating: 70,
              potentialRating: 70,
              payloadJson: '{"id":"p_rejected"}',
            },
          ],
          fixtureEvents: [
            {
              fixtureId: 'fix_1',
              competitionId: 'GB1',
              season: '2024/2025',
              scheduledDate: '2024-08-01',
              homeClubId: 'c1',
              awayClubId: 'c2',
              homeScore: 9, // conflicting!
              awayScore: 1,
              matchEventsJson: '[]',
            },
          ],
        },
      }),
    (err: any) => err instanceof ArchiveConflictError || err?.name === 'ArchiveConflictError'
  );

  const meta = await repo.loadWorldSnapshotWithMeta(careerId);
  assert.equal(meta?.version, 1);
  assert.equal(await repo.getArchivedPlayer(careerId, 'p_rejected'), null);
  await prisma.$disconnect();
});
