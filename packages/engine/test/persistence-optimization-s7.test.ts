import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FootballWorld,
  RoundRobinGenerator,
  InMemoryStorageAdapter,
  SqliteStorageAdapter,
  type ISqliteWorldRepository,
  type SimClub,
  type SimCompetition,
  type SimPlayer,
  type WorldArchiveDelta,
} from '../dist/index.js';

function makeComps(): SimCompetition[] {
  return [
    {
      id: 'FR1',
      name: 'Ligue 1',
      code: 'FR1',
      country: 'France',
      tier: 1,
      reputation: 82,
      format: 'LEAGUE',
      teamsCount: 4,
      relegationSlots: 1,
      promotionSlots: 0,
      continentalSlots: 2,
      active: true,
    },
  ];
}

function makeClubs(): SimClub[] {
  return ['c1', 'c2', 'c3', 'c4'].map((id, idx) => ({
    id,
    name: `Club ${id}`,
    shortName: id.toUpperCase(),
    competitionId: 'FR1',
    reputation: 72 + idx * 2,
    balanceEur: 12_000_000,
    transferBudgetEur: 4_000_000,
    weeklyWageBudgetEur: 180_000,
    trainingFacilities: 65,
    youthFacilities: 65,
    primaryColor: '#112233',
    secondaryColor: '#FFFFFF',
  }));
}

function makePlayers(clubs: SimClub[]): SimPlayer[] {
  const out: SimPlayer[] = [];
  for (const c of clubs) {
    for (let i = 0; i < 18; i++) {
      out.push({
        id: `${c.id}_p${i}`,
        clubId: c.id,
        name: `${c.id} Player ${i}`,
        primaryPosition: i <= 1 ? 'GK' : i <= 6 ? 'CB' : i <= 12 ? 'CM' : 'ST',
        overallRating: 68 + (i % 7),
        potentialRating: 75 + (i % 6),
        condition: 100,
        attributes: {} as any,
        wageWeeklyEur: 3_000,
        marketValueEur: 450_000,
        nationality: 'France',
        dateOfBirth: '1999-05-14',
      });
    }
  }
  return out;
}

class MockArchiveRepo implements ISqliteWorldRepository {
  public saves = new Map<string, { payload_json: string; version: number }>();
  public fixtureArchives = new Map<string, Map<string, any>>();
  public managerLogArchives = new Map<string, Map<string, any>>();
  public txArchives = new Map<string, Map<string, any>>();
  public failNextSave = false;

  async insertNewCareerWorld(params: {
    id: string;
    name: string;
    season: string;
    currentDate: string;
    payloadJson: string;
  }) {
    this.saves.set(params.id, { payload_json: params.payloadJson, version: 1 });
    return { version: 1 };
  }

  async saveWorldSnapshot(
    id: string,
    _name: string,
    _season: string,
    _currentDate: string,
    payloadJson: string,
    expectedVersion: number
  ) {
    const cur = this.saves.get(id);
    if (!cur || cur.version !== expectedVersion) {
      throw new Error('ConcurrencyConflict');
    }
    const nextVersion = cur.version + 1;
    this.saves.set(id, { payload_json: payloadJson, version: nextVersion });
    return { version: nextVersion };
  }

  async loadWorldSnapshotWithMeta(id: string) {
    return this.saves.get(id) ?? null;
  }

  async loadWorldSnapshot(id: string) {
    return this.saves.get(id)?.payload_json ?? null;
  }

  async saveWorldWithArchive(params: {
    id: string;
    name: string;
    season: string;
    currentDate: string;
    payloadJson: string;
    expectedVersion?: number;
    archive: WorldArchiveDelta;
  }) {
    if (this.failNextSave) {
      this.failNextSave = false;
      throw new Error('SimulatedDiskFailure');
    }
    // Atomic simulation: write archives + snapshot together
    const fixMap = this.fixtureArchives.get(params.id) ?? new Map();
    for (const fe of params.archive.fixtureEvents) {
      if (!fixMap.has(fe.fixtureId)) fixMap.set(fe.fixtureId, fe);
    }
    this.fixtureArchives.set(params.id, fixMap);

    const logMap = this.managerLogArchives.get(params.id) ?? new Map();
    for (const ml of params.archive.managerLogs) {
      const key = `${ml.managerId}:${ml.seqIndex}`;
      if (!logMap.has(key)) logMap.set(key, ml);
    }
    this.managerLogArchives.set(params.id, logMap);

    const txMap = this.txArchives.get(params.id) ?? new Map();
    for (const tx of params.archive.transactions) {
      if (!txMap.has(tx.txId)) txMap.set(tx.txId, tx);
    }
    this.txArchives.set(params.id, txMap);

    if (params.expectedVersion === undefined) {
      return this.insertNewCareerWorld({
        id: params.id,
        name: params.name,
        season: params.season,
        currentDate: params.currentDate,
        payloadJson: params.payloadJson,
      });
    }
    return this.saveWorldSnapshot(
      params.id,
      params.name,
      params.season,
      params.currentDate,
      params.payloadJson,
      params.expectedVersion
    );
  }
}

test('S7-1: serializeActiveWorld partitions completed fixture events, manager log overflow, and old transactions', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const world = new FootballWorld(comps, clubs, players, [], {
    seed: 701,
    initializationProfile: 'autonomous',
  });

  const fix = RoundRobinGenerator.generateDoubleRoundRobin(
    'FR1',
    '2024/2025',
    clubs.map((c) => c.id),
    world.calendar.seasonCalendar,
    { seed: 701 }
  );
  world.fixtures.push(...fix);

  for (let d = 0; d < 120; d++) {
    await world.advanceDay();
  }

  // Add >50 manager decision logs to verify overflow partitioning
  const mgr = world.getManager('c1')!;
  for (let i = 0; i < 80; i++) {
    mgr.logDecision(`[S7Test] Decision ${i}`);
  }

  // Record an older-season transaction beyond keepRecentPerClub=60
  const fin = world.transferMarket.finances;
  fin.recordTransaction({
    date: '2023-08-01',
    clubId: 'c1',
    type: 'SPONSORSHIP',
    amountEur: 100_000,
    description: 'Legacy prior-season tx',
  });
  for (let i = 0; i < 65; i++) {
    fin.recordTransaction({
      date: '2024-09-01',
      clubId: 'c1',
      type: 'MATCHDAY_REVENUE',
      amountEur: 1_000,
      description: `Current tx ${i}`,
    });
  }

  const fullBytes = Buffer.byteLength(JSON.stringify(world.serializeWorld()), 'utf8');
  const { state: activeState, archive } = world.serializeActiveWorld();
  const activeBytes = Buffer.byteLength(JSON.stringify(activeState), 'utf8');

  assert.equal(activeState.version, '2.0.0');
  assert.ok(activeBytes < fullBytes, `Active snapshot (${activeBytes}) must be smaller than full (${fullBytes})`);
  assert.ok(archive.fixtureEvents.length > 0, 'Completed fixture events must be extracted to archive');
  assert.ok(archive.managerLogs.length >= 30, 'Manager decision log overflow (>50) must be extracted');
  assert.ok(
    archive.transactions.some((t) => t.txDate === '2023-08-01'),
    'Old-season transaction outside latest 60/club must be extracted'
  );

  // Active state preserves completed scores & scheduled fixtures, but omits archived matchEventsJson
  for (const af of activeState.fixtures) {
    if (af.status === 'COMPLETED') {
      assert.equal(af.matchEventsJson, undefined);
      assert.ok(af.homeScore !== null && af.homeScore !== undefined);
    }
  }
  const activeMgr = activeState.managers!.find((m) => m.profile.clubId === 'c1')!;
  assert.equal(activeMgr.decisionLog.length, 50);
  assert.ok((activeMgr.decisionLogOffset ?? 0) >= 30);
});

test('S7-2: commitArchivedState is non-destructive on failure, idempotent on retry, and career-isolated', async () => {
  const repo = new MockArchiveRepo();
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);

  const worldA = new FootballWorld(comps, clubs, players, [], {
    seed: 702,
    initializationProfile: 'autonomous',
  });
  worldA.fixtures.push(
    ...RoundRobinGenerator.generateDoubleRoundRobin(
      'FR1',
      '2024/2025',
      clubs.map((c) => c.id),
      worldA.calendar.seasonCalendar,
      { seed: 702 }
    )
  );
  await worldA.advanceToNextMatchday(90);
  await worldA.advanceDay();

  const adapterA = new SqliteStorageAdapter(repo, 'career_A');
  await worldA.saveWorld(adapterA);
  const archivedCountAfterSave1 = repo.fixtureArchives.get('career_A')!.size;
  assert.ok(archivedCountAfterSave1 > 0);

  // Simulate a failed save: in-memory state must NOT be trimmed
  await worldA.advanceToNextMatchday(90);
  await worldA.advanceDay();
  const pendingEventsBeforeFail = worldA.fixtures.filter(
    (f) => f.status === 'COMPLETED' && f.matchEventsJson
  ).length;
  assert.ok(pendingEventsBeforeFail > 0);

  repo.failNextSave = true;
  await assert.rejects(() => worldA.saveWorld(adapterA), /SimulatedDiskFailure/);

  const pendingEventsAfterFail = worldA.fixtures.filter(
    (f) => f.status === 'COMPLETED' && f.matchEventsJson
  ).length;
  assert.equal(pendingEventsAfterFail, pendingEventsBeforeFail, 'Failed save must not trim in-memory events');

  // Retry succeeds and is idempotent across repeated saves
  await worldA.saveWorld(adapterA);
  const countAfterRetry = repo.fixtureArchives.get('career_A')!.size;
  assert.equal(countAfterRetry, archivedCountAfterSave1 + pendingEventsBeforeFail);

  await worldA.saveWorld(adapterA);
  assert.equal(repo.fixtureArchives.get('career_A')!.size, countAfterRetry, 'Repeated save must not duplicate archive');
  assert.equal(repo.fixtureArchives.has('career_B'), false, 'Career A archives must not leak to Career B');
});

test('S7-3: Legacy 1.0.0 snapshot loads cleanly without recalibration and upgrades to 2.0.0 on save', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);
  const legacyWorld = new FootballWorld(comps, clubs, players, [], {
    seed: 703,
    initializationProfile: 'career',
    humanClubs: ['c1'],
  });
  legacyWorld.fixtures.push(
    ...RoundRobinGenerator.generateDoubleRoundRobin(
      'FR1',
      '2024/2025',
      clubs.map((c) => c.id),
      legacyWorld.calendar.seasonCalendar,
      { seed: 703 }
    )
  );
  for (let d = 0; d < 60; d++) await legacyWorld.advanceDay();

  const legacySnapshot = legacyWorld.serializeWorld();
  assert.equal(legacySnapshot.version, '1.0.0');
  const expectedC1Balance = legacyWorld.transferMarket.finances.getFinances('c1')!.balanceEur;

  const repo = new MockArchiveRepo();
  await repo.insertNewCareerWorld({
    id: 'legacy_save_1',
    name: 'Legacy Save',
    season: legacyWorld.currentSeason,
    currentDate: legacyWorld.currentDate.toISOString().split('T')[0],
    payloadJson: JSON.stringify(legacySnapshot),
  });

  const adapter = new SqliteStorageAdapter(repo, 'legacy_save_1');
  const hydrated = new FootballWorld(comps, clubs, players, [], { seed: 1 });
  await hydrated.loadWorld(adapter);

  assert.equal(
    hydrated.transferMarket.finances.getFinances('c1')!.balanceEur,
    expectedC1Balance,
    'Legacy balance must be preserved identically'
  );
  assert.equal(hydrated.isHumanControlled('c1'), true);

  await hydrated.saveWorld(adapter);
  const upgraded = JSON.parse((await repo.loadWorldSnapshot('legacy_save_1'))!);
  assert.equal(upgraded.version, '2.0.0');
  assert.ok(repo.fixtureArchives.get('legacy_save_1')!.size > 0);
});

test('S7-4: Deterministic equivalence between unoptimized full-world and S7 hybrid active+archive reload', async () => {
  const comps = makeComps();
  const clubs = makeClubs();
  const players = makePlayers(clubs);

  const makeSeeded = () => {
    const w = new FootballWorld(comps, makeClubs(), makePlayers(clubs), [], {
      seed: 704,
      initializationProfile: 'autonomous',
    });
    w.fixtures.push(
      ...RoundRobinGenerator.generateDoubleRoundRobin(
        'FR1',
        '2024/2025',
        clubs.map((c) => c.id),
        w.calendar.seasonCalendar,
        { seed: 704 }
      )
    );
    return w;
  };

  const wFull = makeSeeded();
  const wOpt = makeSeeded();

  for (let d = 0; d < 90; d++) {
    await wFull.advanceDay();
    await wOpt.advanceDay();
  }

  // Save/reload wFull via legacy InMemoryStorageAdapter, and wOpt via S7 archive adapter
  const memAdapter = new InMemoryStorageAdapter();
  await wFull.saveWorld(memAdapter);
  const wFullReloaded = makeSeeded();
  await wFullReloaded.loadWorld(memAdapter);

  const repo = new MockArchiveRepo();
  const optAdapter = new SqliteStorageAdapter(repo, 'opt_704');
  await wOpt.saveWorld(optAdapter);
  const wOptReloaded = makeSeeded();
  await wOptReloaded.loadWorld(optAdapter);

  // Advance both 30 more days and verify identical gameplay outcomes
  for (let d = 0; d < 30; d++) {
    await wFullReloaded.advanceDay();
    await wOptReloaded.advanceDay();
  }

  assert.deepEqual(wOptReloaded.getStandings('FR1'), wFullReloaded.getStandings('FR1'));
  assert.equal(
    wOptReloaded.transferMarket.finances.getFinances('c1')!.balanceEur,
    wFullReloaded.transferMarket.finances.getFinances('c1')!.balanceEur
  );
  assert.equal(
    wOptReloaded.fixtures.filter((f) => f.status === 'COMPLETED').length,
    wFullReloaded.fixtures.filter((f) => f.status === 'COMPLETED').length
  );
});
