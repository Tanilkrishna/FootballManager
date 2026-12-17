import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { prepareTestDatabase, cleanupTestDatabase } from '@fbm/db/testing';

const testDbPath = prepareTestDatabase({ workerId: `s11_f5_${Date.now()}` });

const {
  prisma,
  worldRepository,
  CorruptedSnapshotError,
} = await import('../src/server/db/client.ts');
const {
  encodeArchivePayload,
  decodeArchivePayload,
  ARCHIVE_BIN_MAGIC,
} = await import('@fbm/db');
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

test('S11.F5-1: Binary archive codec supports legacy JSON, gz Base64, FBM\\x01 binary, corruption detection, and resumable migration', async () => {
  const sampleJson = JSON.stringify({
    events: Array.from({ length: 20 }, (_, i) => ({
      minute: i * 4 + 1,
      type: 'PASS',
      playerId: `p_${i}`,
      x: 50 + i,
      y: 30,
    })),
  });

  // 1. Binary encoding & decoding
  const encodedBin = encodeArchivePayload(sampleJson);
  assert.ok(Buffer.isBuffer(encodedBin), 'encodeArchivePayload should return binary Buffer for payloads > 128 bytes');
  assert.equal(encodedBin.subarray(0, 4).compare(ARCHIVE_BIN_MAGIC), 0);
  assert.equal(decodeArchivePayload(encodedBin), sampleJson);

  // 2. Legacy gz: Base64 & raw JSON compatibility
  const gzB64 = 'gz:' + gzipSync(Buffer.from(sampleJson, 'utf8')).toString('base64');
  assert.equal(decodeArchivePayload(gzB64), sampleJson);
  assert.equal(decodeArchivePayload(sampleJson), sampleJson);
  assert.ok(encodedBin.length < Buffer.byteLength(gzB64, 'utf8'), 'Binary BLOB must be strictly smaller than gz: Base64');

  // 3. Corruption & invalid codec version detection
  const badVer = Buffer.from(encodedBin);
  badVer[3] = 2;
  assert.throws(() => decodeArchivePayload(badVer), CorruptedSnapshotError);

  const corruptGz = Buffer.from(encodedBin);
  corruptGz[corruptGz.length - 3] ^= 0xff;
  assert.throws(() => decodeArchivePayload(corruptGz), CorruptedSnapshotError);

  assert.throws(() => decodeArchivePayload(Buffer.from('BAD!payload')), CorruptedSnapshotError);

  // 4. Mixed-format migration & canonical parity + storage stats distinction
  const careerId = `s11_f5_bin_${Date.now()}`;
  const world = createMiniWorld(101);
  const adapter = new SqliteStorageAdapter(worldRepository, careerId);
  await world.saveWorld(adapter);

  await worldRepository.ensureArchiveTables();
  await prisma.$executeRawUnsafe(
    `INSERT INTO career_fixture_archives
     (career_id, fixture_id, competition_id, season, scheduled_date, home_club_id, away_club_id, home_score, away_score, match_events_json)
     VALUES (?, ?, 'GB1', '2024/2025', '2024-08-10', 'c_1', 'c_2', 2, 1, ?)`,
    careerId,
    'fix_legacy_json',
    sampleJson
  );
  await prisma.$executeRawUnsafe(
    `INSERT INTO career_transaction_archives
     (career_id, tx_id, club_id, tx_type, amount_eur, tx_date, season, description, reference_id, payload_json)
     VALUES (?, ?, 'c_1', 'MATCHDAY_INCOME', 500000, '2024-08-10', '2024/2025', 'Gate receipts', 'ref_1', ?)`,
    careerId,
    'tx_legacy_gz',
    gzB64
  );

  const mig1 = await worldRepository.migrateCareerArchivesToBinary(careerId, { batchSize: 100 });
  assert.equal(mig1.migratedFixtures, 1);
  assert.equal(mig1.migratedTransactions, 1);
  assert.equal(mig1.verifiedCanonicalParity, true);
  assert.ok(mig1.bytesAfter < mig1.bytesBefore, 'Migration must reduce encoded byte footprint');

  // Repeat migration is idempotent
  const mig2 = await worldRepository.migrateCareerArchivesToBinary(careerId, { batchSize: 100 });
  assert.equal(mig2.migratedFixtures, 0);
  assert.equal(mig2.migratedTransactions, 0);

  // Storage stats distinguish logical vs encoded bytes
  const stats = await worldRepository.getCareerStorageStats(careerId);
  assert.ok(stats.totalLogicalArchiveBytes > stats.totalEncodedArchiveBytes);

  // Historical queries decode seamlessly
  const fixDetail = await worldRepository.getArchivedFixtureEvents(careerId, 'fix_legacy_json');
  assert.equal(fixDetail?.matchEventsJson, sampleJson);
  const txRows = await worldRepository.queryArchivedTransactions(careerId, { limit: 10 });
  assert.equal(txRows[0]?.payloadJson, sampleJson);
});

test('S11.F5-2: Bounded financial idempotency hydration preserves Season 1 duplicate protection & batched lookup', async () => {
  const careerId = `s11_f5_idem_${Date.now()}`;
  const world = createMiniWorld(202);
  const adapter = new SqliteStorageAdapter(worldRepository, careerId);
  await world.saveWorld(adapter);

  // Insert 30 historical Season 1 idempotency keys directly into committed storage
  await worldRepository.ensureArchiveTables();
  for (let i = 0; i < 30; i++) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO career_financial_idempotency (career_id, event_category, event_key, club_id, tx_id, amount_eur)
       VALUES (?, 'GATE_REVENUE', ?, 'c_1', ?, 100000)`,
      careerId,
      `s1_fix_${i}`,
      `tx_s1_${i}`
    );
  }
  // Insert 1 uncommitted staged key (must NOT be visible)
  await prisma.$executeRawUnsafe(
    `INSERT INTO save_generations (career_id, generation_id, expected_version, status) VALUES (?, 'gen_staged_only', 1, 'STAGED')`,
    careerId
  );
  await prisma.$executeRawUnsafe(
    `INSERT INTO career_financial_idempotency (career_id, event_category, event_key, club_id, tx_id, amount_eur, generation_id)
     VALUES (?, 'GATE_REVENUE', 'staged_fix_99', 'c_1', 'tx_staged', 100000, 'gen_staged_only')`,
    careerId
  );

  // Bounded active working set loads at most limit=5 keys
  const active5 = await adapter.loadActiveFinancialIdempotencyKeys(5);
  assert.equal(active5.length, 5);

  // Reload world and verify historical Season 1 key beyond active window resolves via SQLite
  const reloaded = createMiniWorld(202);
  await reloaded.loadWorld(adapter);

  assert.equal(await reloaded.hasDurableIdempotencyKey('GATE_REVENUE', 's1_fix_0'), true);
  assert.equal(await reloaded.hasDurableIdempotencyKey('GATE_REVENUE', 'staged_fix_99'), false);

  // Batched lookup resolves multiple historical keys in one query and excludes staged keys
  const batchFound = await adapter.getExistingFinancialIdempotencyKeys([
    { eventCategory: 'GATE_REVENUE', eventKey: 's1_fix_0' },
    { eventCategory: 'GATE_REVENUE', eventKey: 's1_fix_15' },
    { eventCategory: 'GATE_REVENUE', eventKey: 'staged_fix_99' },
    { eventCategory: 'GATE_REVENUE', eventKey: 'non_existent_key' },
  ]);
  assert.deepEqual(batchFound.sort(), ['GATE_REVENUE::s1_fix_0', 'GATE_REVENUE::s1_fix_15']);

  // Cache invalidation allows newly committed key to be seen after absent check
  assert.equal(await reloaded.hasDurableIdempotencyKey('SPONSORSHIP', 'late_key_1'), false);
  await prisma.$executeRawUnsafe(
    `INSERT INTO career_financial_idempotency (career_id, event_category, event_key, club_id, tx_id, amount_eur)
     VALUES (?, 'SPONSORSHIP', 'late_key_1', 'c_1', 'tx_late', 50000)`,
    careerId
  );
  reloaded.invalidateFinancialKeyCache();
  assert.equal(await reloaded.hasDurableIdempotencyKey('SPONSORSHIP', 'late_key_1'), true);
});

test('S11.F5-3: >15,000-key dataset keeps active hydration bounded at 15,000 while Season 1 keys remain protected', async () => {
  const careerId = `s11_f5_16k_${Date.now()}`;
  const world = createMiniWorld(303);
  const adapter = new SqliteStorageAdapter(worldRepository, careerId);
  await world.saveWorld(adapter);

  await worldRepository.ensureArchiveTables();
  // Bulk insert 16,000 keys across 16 batches (> 15,000 hydration limit)
  for (let b = 0; b < 16; b++) {
    const placeholders = Array.from({ length: 1000 }, () => `(?, 'GATE_REVENUE', ?, 'c_1', ?, 10000)`).join(', ');
    const args: any[] = [];
    for (let j = 0; j < 1000; j++) {
      const idx = b * 1000 + j;
      args.push(careerId, `hist_s1_${idx}`, `tx_16k_${idx}`);
    }
    await prisma.$executeRawUnsafe(
      `INSERT INTO career_financial_idempotency (career_id, event_category, event_key, club_id, tx_id, amount_eur)
       VALUES ${placeholders}`,
      ...args
    );
  }

  const activeDefault = await adapter.loadActiveFinancialIdempotencyKeys();
  assert.equal(activeDefault.length, 15000, 'Default active hydration must stay bounded at 15,000');

  const reloaded = createMiniWorld(303);
  await reloaded.loadWorld(adapter);

  // Oldest Season 1 key (hist_s1_0) is evicted from the 15,000-key active set but resolves via SQLite
  assert.equal(reloaded.durableIdempotencyGuard.hasKey('GATE_REVENUE', 'hist_s1_0'), false);
  assert.equal(await reloaded.hasDurableIdempotencyKey('GATE_REVENUE', 'hist_s1_0'), true);
  // Batched lookup finds oldest + newest keys
  const found = await adapter.getExistingFinancialIdempotencyKeys([
    { eventCategory: 'GATE_REVENUE', eventKey: 'hist_s1_0' },
    { eventCategory: 'GATE_REVENUE', eventKey: 'hist_s1_15999' },
    { eventCategory: 'GATE_REVENUE', eventKey: 'missing_key' },
  ]);
  assert.deepEqual(found.sort(), ['GATE_REVENUE::hist_s1_0', 'GATE_REVENUE::hist_s1_15999']);
});
