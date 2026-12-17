import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { prepareIsolatedRuntimeDb } from '../runtime/server.mjs';
import { checkWorldInvariants, collectPopulationAndFinancialMetrics, InvariantTracker } from './invariants.mjs';

function measurePhysicalDbBytes(dbPath) {
  const mainBytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;
  const walBytes = fs.existsSync(`${dbPath}-wal`) ? fs.statSync(`${dbPath}-wal`).size : 0;
  const shmBytes = fs.existsSync(`${dbPath}-shm`) ? fs.statSync(`${dbPath}-shm`).size : 0;
  return { mainBytes, walBytes, shmBytes, totalBytes: mainBytes + walBytes + shmBytes };
}

export function loadPristineDataFromSqlite(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const rawComps = db.prepare('SELECT * FROM Competition').all();
    const rawClubs = db.prepare('SELECT * FROM Club').all();
    const rawPlayers = db.prepare('SELECT * FROM Player').all();
    const rawPositions = db.prepare('SELECT * FROM PlayerPosition').all();
    const rawAttrs = db.prepare('SELECT * FROM PlayerAttributes').all();
    const rawFixtures = db.prepare("SELECT * FROM Fixture WHERE season = '2024/2025'").all();

    const posByPlayer = new Map();
    for (const pos of rawPositions) {
      if (!posByPlayer.has(pos.playerId)) posByPlayer.set(pos.playerId, []);
      posByPlayer.get(pos.playerId).push(pos);
    }
    const attrByPlayer = new Map();
    for (const a of rawAttrs) {
      attrByPlayer.set(a.playerId, a);
    }

    const competitions = rawComps.map((c) => {
      const normalizedFormat = c.country !== 'Europe' && c.format === 'GROUP_KNOCKOUT' ? 'LEAGUE' : c.format;
      return {
        id: c.id,
        name: c.name,
        code: c.code,
        country: c.country,
        tier: c.tier,
        reputation: c.reputation,
        format: normalizedFormat,
        teamsCount: c.teamsCount,
        relegationSlots: c.relegationSlots,
        promotionSlots: c.promotionSlots,
        continentalSlots: c.continentalSlots,
        active: Boolean(c.active),
        rules: {
          pointsForWin: 3,
          pointsForDraw: 1,
          pointsForLoss: 0,
          tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
          relegationSlots: c.relegationSlots,
          promotionSlots: c.promotionSlots,
          continentalSlots: { championsLeague: [1, 2, 3, 4], europaLeague: [5], conferenceLeague: [6] },
        },
      };
    });

    const clubs = rawClubs.map((c) => ({
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      competitionId: c.competitionId,
      reputation: c.reputation,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
      balanceEur: Number(c.balanceEur),
      transferBudgetEur: Number(c.transferBudgetEur),
      weeklyWageBudgetEur: Number(c.weeklyWageBudgetEur),
    }));

    const players = rawPlayers.map((p) => {
      const pPos = posByPlayer.get(p.id) || [];
      const primaryPos = pPos.find((x) => x.isPrimary)?.position || pPos[0]?.position || 'CM';
      const a = attrByPlayer.get(p.id);
      const baseRep = Math.max(30, Math.min(95, p.overallRating || 60));
      const attrs = a
        ? { ...a }
        : {
            ballControl: baseRep, crossing: baseRep, curve: baseRep, dribbling: baseRep, finishing: baseRep,
            freeKickAccuracy: baseRep, headingAccuracy: baseRep, longPassing: baseRep, longShots: baseRep,
            marking: baseRep, penalties: baseRep, shortPassing: baseRep, shotPower: baseRep, slidingTackle: baseRep,
            standingTackle: baseRep, volleys: baseRep, aggression: baseRep, anticipation: baseRep, composure: baseRep,
            concentration: baseRep, decisions: baseRep, determination: baseRep, flair: baseRep, leadership: baseRep,
            offTheBall: baseRep, positioning: baseRep, teamwork: baseRep, vision: baseRep, workRateAttacking: baseRep,
            workRateDefending: baseRep, acceleration: baseRep, agility: baseRep, balance: baseRep, jumpingReach: baseRep,
            naturalFitness: baseRep, pace: baseRep, stamina: baseRep, strength: baseRep,
            gkDiving: primaryPos === 'GK' ? baseRep : 10, gkHandling: primaryPos === 'GK' ? baseRep : 10,
            gkKicking: primaryPos === 'GK' ? baseRep : 10, gkPositioning: primaryPos === 'GK' ? baseRep : 10,
            gkReflexes: primaryPos === 'GK' ? baseRep : 10, gkOneOnOnes: primaryPos === 'GK' ? baseRep : 10,
            injuryProneness: 20, consistency: 75, bigMatchTemperament: 75, controversy: 20, ambition: 75, loyalty: 75,
          };

      return {
        id: p.id,
        clubId: p.clubId || undefined,
        name: p.commonName || `${p.firstName} ${p.lastName}`,
        primaryPosition: primaryPos,
        overallRating: p.overallRating,
        potentialRating: p.potentialRating,
        condition: 100,
        attributes: attrs,
        wageWeeklyEur: Number(p.wageWeeklyEur),
        marketValueEur: Number(p.marketValueEur),
        nationality: p.nationality || 'England',
        dateOfBirth: p.birthDate && p.birthDate !== 'UNKNOWN' ? p.birthDate : undefined,
        provenanceJson: p.provenanceJson,
      };
    });

    const fixtures = rawFixtures.map((f) => ({
      id: f.id,
      competitionId: f.competitionId,
      season: f.season,
      round: f.round,
      homeClubId: f.homeClubId,
      awayClubId: f.awayClubId,
      scheduledDate: f.scheduledDate,
      status: f.status,
      homeScore: f.homeScore,
      awayScore: f.awayScore,
      isVerified: Boolean(f.isVerified),
      isHistorical: Boolean(f.isVerified),
    }));

    return { competitions, clubs, players, fixtures };
  } finally {
    db.close();
  }
}

export async function createEngineWorld(repoRoot, dbPath, seed, initializationProfile = 'autonomous') {
  const engineUrl = pathToFileURL(path.join(repoRoot, 'packages/engine/dist/index.js')).href;
  const engine = await import(engineUrl);
  const { FootballWorld, RoundRobinGenerator, SeasonCalendar, InMemoryStorageAdapter, DeterministicPRNG } = engine;
  const data = loadPristineDataFromSqlite(dbPath);
  const seasonCalendar = new SeasonCalendar();
  let fixtures = data.fixtures;

  for (const comp of data.competitions) {
    if (comp.format !== 'LEAGUE' || !comp.active) continue;
    const compFixtures = fixtures.filter((f) => f.competitionId === comp.id);
    const hasScheduled = compFixtures.some((f) => f.status === 'SCHEDULED');
    const hasHistoricalCompleted = compFixtures.some((f) => f.status === 'COMPLETED' || f.isVerified);
    if (!hasScheduled || hasHistoricalCompleted) {
      const compClubIds = data.clubs.filter((c) => c.competitionId === comp.id).map((c) => c.id);
      if (compClubIds.length >= 2) {
        fixtures = fixtures.filter((f) => f.competitionId !== comp.id);
        fixtures.push(...RoundRobinGenerator.generateDoubleRoundRobin(comp.id, '2024/2025', compClubIds, seasonCalendar, { seed }));
      }
    }
  }

  const world = new FootballWorld(data.competitions, data.clubs, data.players, fixtures, {
    seed,
    initializationProfile,
  });
  return { world, engine, InMemoryStorageAdapter, DeterministicPRNG };
}

function summarizeWorldInitialization(world, profile) {
  const org = world.clubOrgState;
  return {
    profile,
    clubsTotal: world.clubs.length,
    clubsWithFinancialState: world.transferMarket?.finances ? world.clubs.filter((c) => Boolean(world.transferMarket.finances.getFinances(c.id))).length : 0,
    clubsWithOrgInfra: org ? Object.keys(org.infrastructureByClub || {}).length : 0,
    clubsWithStaff: org ? Object.keys(org.staffByClub || {}).length : 0,
    clubsWithTraining: org ? Object.keys(org.trainingByClub || {}).length : 0,
    clubsWithAcademy: org ? Object.keys(org.academyByClub || {}).length : 0,
    clubsWithStadiumOps: org ? Object.keys(org.stadiumOpsByClub || {}).length : 0,
    clubsWithOrgFinanceProfile: org ? Object.keys(org.financialProfilesByClub || {}).length : 0,
    hasCareerState: Boolean(world.careerState),
  };
}

function safeArrayJsonBytes(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return 2;
  let total = 2;
  for (let i = 0; i < arr.length; i += 5000) {
    total += Buffer.byteLength(JSON.stringify(arr.slice(i, i + 5000)), 'utf8');
  }
  return total;
}

function safeArchiveBytes(archive) {
  if (!archive) return 0;
  try {
    return Buffer.byteLength(JSON.stringify(archive), 'utf8');
  } catch {
    return (
      safeArrayJsonBytes(archive.fixtureEvents) +
      safeArrayJsonBytes(archive.managerLogs) +
      safeArrayJsonBytes(archive.transactions)
    );
  }
}

function measureSnapshotBreakdown(state) {
  const breakdown = {};
  for (const key of Object.keys(state)) {
    breakdown[key] = Buffer.byteLength(JSON.stringify(state[key] ?? null), 'utf8');
  }
  return breakdown;
}

function digestWorldState(world) {
  const state = world.serializeWorld();
  const canonical = {
    season: state.currentSeason,
    date: state.currentDate,
    clubsCount: state.clubs?.length ?? 0,
    playersCount: state.players?.length ?? 0,
    completedFixtures: (state.fixtures || []).filter((f) => f.status === 'COMPLETED').length,
    totalBalance: (state.clubs || []).reduce((s, c) => s + (c.balanceEur || 0), 0),
  };
  return {
    summary: canonical,
    sha256: crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex'),
  };
}

export async function runMultiSeasonSimulation({
  repoRoot,
  tracker: artifactTracker,
  seasons = 1,
  mode = 'world',
  profile = 'autonomous',
  seed = 1337,
  clubId = null,
  maxDays = null,
  timeoutMs = 300_000,
  resumeDb = null,
  resumeCareer = null,
  keepCheckpoint = false,
  verifyPersistence = false,
  verifyDeterminism = false,
  failFast = false,
  signal = null,
}) {
  const startMs = Date.now();
  const workerId = `diag_sim_${Date.now()}`;
  const { dbPath } = await prepareIsolatedRuntimeDb(repoRoot, workerId, keepCheckpoint ? null : artifactTracker);
  if (resumeDb && fs.existsSync(resumeDb)) {
    fs.copyFileSync(resumeDb, dbPath);
    if (fs.existsSync(`${resumeDb}-wal`)) fs.copyFileSync(`${resumeDb}-wal`, `${dbPath}-wal`);
    if (fs.existsSync(`${resumeDb}-shm`)) fs.copyFileSync(`${resumeDb}-shm`, `${dbPath}-shm`);
  }
  const { world, engine, InMemoryStorageAdapter, DeterministicPRNG } = await createEngineWorld(repoRoot, dbPath, seed, profile);
  const initializationSummary = summarizeWorldInitialization(world, profile);

  let sqliteCtx = null;
  if (verifyPersistence || resumeDb) {
    const dbUrl = pathToFileURL(path.join(repoRoot, 'packages/db/dist/index.js')).href;
    const { PrismaClient, SqliteWorldRepository } = await import(dbUrl);
    const { SqliteStorageAdapter } = engine;
    const prisma = new PrismaClient({ datasources: { db: { url: `file:${dbPath}` } } });
    const repo = new SqliteWorldRepository(prisma);
    await repo.ensureSaveGameTable();
    await repo.ensureArchiveTables();
    const careerId = resumeCareer || `s8_sim_${seed}_${Date.now()}`;
    const adapter = new SqliteStorageAdapter(repo, careerId, `S8 Sim Seed ${seed}`);
    sqliteCtx = { prisma, repo, adapter, careerId };
    if (resumeDb && resumeCareer) {
      await world.loadWorld(adapter);
    }
  }

  if ((mode === 'career' || mode === 'randomized') && world.clubs.length > 0) {
    const targetClub = clubId ? world.clubs.find((c) => c.id === clubId) : world.clubs[0];
    if (targetClub && typeof world.setHumanControlled === 'function') {
      world.setHumanControlled(targetClub.id, true);
    }
  }

  const prng = new DeterministicPRNG(seed);
  const invTracker = new InvariantTracker();
  const seasonSummaries = [];
  const metricsHistory = [];

  const initialState = world.serializeWorld();
  const initialBytes = Buffer.byteLength(JSON.stringify(initialState), 'utf8');
  const initialMetrics = collectPopulationAndFinancialMetrics(world, 'initial', initialBytes);
  initialMetrics.snapshotBreakdown = measureSnapshotBreakdown(initialState);
  metricsHistory.push(initialMetrics);

  let simulatedDays = 0;
  let calendarTransitions = 0;
  let completedSeasons = 0;
  let currentSeason = world.currentSeason;
  let prevDateIso = world.currentDate instanceof Date ? world.currentDate.toISOString().slice(0, 10) : String(world.currentDate).slice(0, 10);
  let interrupted = false;
  let timedOut = false;
  let runtimeException = null;
  const maxDayLimit = maxDays ?? seasons * 420;

  const marketTotals = {
    renewalAttempts: 0,
    renewalsSucceeded: 0,
    renewalsRejectedAffordability: 0,
    renewalsRejectedWillingness: 0,
    freeAgentSignings: 0,
    completedTransfers: 0,
    expiredContracts: 0,
  };

  while (completedSeasons < seasons && simulatedDays < maxDayLimit) {
    if (signal?.aborted) {
      interrupted = true;
      break;
    }
    if (Date.now() - startMs >= timeoutMs) {
      timedOut = true;
      break;
    }

    try {
      if (mode === 'randomized' && simulatedDays % 7 === 0 && world.humanClubId && typeof world.setClubTactics === 'function') {
        const formations = ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2'];
        const mentalities = ['DEFENSIVE', 'BALANCED', 'ATTACKING'];
        const form = formations[prng.nextInt(0, formations.length - 1)];
        const ment = mentalities[prng.nextInt(0, mentalities.length - 1)];
        try {
          world.setClubTactics(world.humanClubId, { formation: form, mentality: ment });
        } catch {
          // Ignore if method signature differs
        }
      }

      await world.advanceDay();
      simulatedDays++;
      const mr = world.lastMarketReport;
      if (mr) {
        marketTotals.renewalAttempts += mr.renewalAttempts || 0;
        marketTotals.renewalsSucceeded += mr.renewalsSucceeded || 0;
        marketTotals.renewalsRejectedAffordability += mr.renewalsRejectedAffordability || 0;
        marketTotals.renewalsRejectedWillingness += mr.renewalsRejectedWillingness || 0;
        marketTotals.freeAgentSignings += mr.freeAgentSigningsCount || 0;
        marketTotals.completedTransfers += mr.completedTransfers?.length || 0;
        marketTotals.expiredContracts += mr.expiredContractsCount || 0;
      }

      if (simulatedDays % 7 === 0 || world.currentSeason !== currentSeason) {
        checkWorldInvariants(world, prevDateIso, invTracker);
      }

      prevDateIso = world.currentDate instanceof Date ? world.currentDate.toISOString().slice(0, 10) : String(world.currentDate).slice(0, 10);

      if (world.currentSeason !== currentSeason) {
        calendarTransitions++;
        const prevSeasonFixtures = world.fixtures.filter((f) => f.season === currentSeason);
        const prevCompleted = prevSeasonFixtures.filter((f) => f.status === 'COMPLETED').length;
        const prevPending = prevSeasonFixtures.filter((f) => f.status === 'SCHEDULED').length;
        const prevPostponed = prevSeasonFixtures.filter((f) => f.status === 'POSTPONED').length;
        const prevCancelled = prevSeasonFixtures.filter((f) => f.status === 'CANCELLED').length;
        const prevAbandoned = prevSeasonFixtures.filter((f) => f.status === 'ABANDONED').length;
        const nextSeasonFixtures = world.fixtures.filter((f) => f.season === world.currentSeason);

        const seasonCompetitiveComplete =
          prevSeasonFixtures.length > 0 && prevPending === 0 && prevPostponed === 0 && prevCompleted > 0;
        if (seasonCompetitiveComplete) {
          completedSeasons++;
        } else {
          invTracker.recordViolation({
            ruleId: 'CALENDAR_WITHOUT_COMPETITION_COMPLETION',
            season: currentSeason,
            date: prevDateIso,
            expected: 'All season fixtures resolved (0 SCHEDULED, 0 POSTPONED)',
            actual: `total=${prevSeasonFixtures.length}, completed=${prevCompleted}, scheduled=${prevPending}, postponed=${prevPostponed}, cancelled=${prevCancelled}, abandoned=${prevAbandoned}`,
          });
        }

        if (nextSeasonFixtures.length === 0) {
          invTracker.recordViolation({
            ruleId: 'MISSING_NEXT_SEASON_FIXTURES',
            season: world.currentSeason,
            date: prevDateIso,
            expected: '> 0 fixtures generated for next season',
            actual: '0 fixtures generated',
          });
        }

        const serStart = Date.now();
        const activePack = typeof world.serializeActiveWorld === 'function' ? world.serializeActiveWorld() : null;
        const activeSnapBytes = activePack ? Buffer.byteLength(JSON.stringify(activePack.state), 'utf8') : 0;
        const archiveDeltaBytes = activePack ? safeArchiveBytes(activePack.archive) : 0;
        const serMs = Date.now() - serStart;

        let sqliteSaveMs = null;
        let storageStats = null;
        let physicalDb = null;
        if (sqliteCtx) {
          const sStart = Date.now();
          await world.saveWorld(sqliteCtx.adapter);
          sqliteSaveMs = Date.now() - sStart;
          storageStats = await sqliteCtx.repo.getCareerStorageStats(sqliteCtx.careerId);
          physicalDb = measurePhysicalDbBytes(dbPath);
        }

        const snapBytes = activeSnapBytes || Buffer.byteLength(JSON.stringify(world.serializeWorld()), 'utf8');
        const m = collectPopulationAndFinancialMetrics(world, `season_${calendarTransitions}`, activeSnapBytes || snapBytes);
        m.serializationMs = serMs;
        m.sqliteSaveMs = sqliteSaveMs;
        m.activeSnapshotBytes = activeSnapBytes;
        m.archiveDeltaBytes = archiveDeltaBytes;
        m.archiveLogicalBytes = storageStats ? storageStats.totalLogicalArchiveBytes : archiveDeltaBytes;
        m.storageStats = storageStats;
        m.physicalDb = physicalDb;
        m.snapshotBreakdown = activePack ? measureSnapshotBreakdown(activePack.state) : null;
        metricsHistory.push(m);
        seasonSummaries.push({
          seasonNumber: calendarTransitions,
          completedSeasonLabel: currentSeason,
          newSeasonLabel: world.currentSeason,
          competitiveComplete: seasonCompetitiveComplete,
          prevSeasonTotalFixtures: prevSeasonFixtures.length,
          prevSeasonCompletedFixtures: prevCompleted,
          prevSeasonPendingFixtures: prevPending,
          prevSeasonPostponedFixtures: prevPostponed,
          prevSeasonCancelledFixtures: prevCancelled,
          prevSeasonAbandonedFixtures: prevAbandoned,
          nextSeasonGeneratedFixtures: nextSeasonFixtures.length,
          simulatedDaysTotal: simulatedDays,
          snapshotBytes: snapBytes,
          activeSnapshotBytes: activeSnapBytes,
          archiveDeltaBytes,
          archiveLogicalBytes: m.archiveLogicalBytes,
          serializationMs: serMs,
          sqliteSaveMs,
          economySnapshot: typeof world.computeWorldEconomySnapshot === 'function' ? world.computeWorldEconomySnapshot() : null,
        });
        currentSeason = world.currentSeason;
      }

      if (failFast && invTracker.checksFailed > 0) {
        break;
      }
    } catch (err) {
      runtimeException = err instanceof Error ? err.stack || err.message : String(err);
      invTracker.recordViolation({
        ruleId: 'ENGINE_RUNTIME_EXCEPTION',
        severity: 'RUNTIME_EXCEPTION',
        season: world.currentSeason,
        date: prevDateIso,
        expected: 'advanceDay() completes without throwing',
        actual: err instanceof Error ? err.message : String(err),
      });
      break;
    }
  }

  // Final invariant check at end of run
  checkWorldInvariants(world, prevDateIso, invTracker);
  const finalActivePack = typeof world.serializeActiveWorld === 'function' ? world.serializeActiveWorld() : null;
  const finalActiveSnapBytes = finalActivePack ? Buffer.byteLength(JSON.stringify(finalActivePack.state), 'utf8') : 0;
  const finalArchiveLogicalBytes = finalActivePack ? safeArchiveBytes(finalActivePack.archive) : 0;
  let finalSnapBytes = finalActiveSnapBytes + finalArchiveLogicalBytes;
  try {
    finalSnapBytes = Buffer.byteLength(JSON.stringify(world.serializeWorld()), 'utf8');
  } catch {
    // Archive exceeds single-string V8 JSON limit; use active + chunked archive bytes
  }
  const finalArchiveCounts = finalActivePack
    ? {
        fixtureEvents: finalActivePack.archive.fixtureEvents.length,
        managerLogs: finalActivePack.archive.managerLogs.length,
        transactions: finalActivePack.archive.transactions.length,
      }
    : { fixtureEvents: 0, managerLogs: 0, transactions: 0 };
  const memUsage = process.memoryUsage();
  const peakMemory = {
    rssMB: +(memUsage.rss / 1048576).toFixed(2),
    heapUsedMB: +(memUsage.heapUsed / 1048576).toFixed(2),
  };
  if (metricsHistory.length === 1 || simulatedDays > 0) {
    const finalM = collectPopulationAndFinancialMetrics(world, 'final', finalSnapBytes);
    finalM.activeSnapshotBytes = finalActiveSnapBytes;
    finalM.archiveLogicalBytes = finalArchiveLogicalBytes;
    metricsHistory.push(finalM);
  }

  // Persistence verification (save & reload via SQLite hybrid active+archive adapter)
  let persistenceResult = {
    verified: false,
    skipped: !verifyPersistence,
    match: null,
    saveMs: null,
    ordinarySaveMs: null,
    loadMs: null,
    snapshotBytes: finalSnapBytes,
    activeSnapshotBytes: finalActiveSnapBytes,
    archiveLogicalBytes: finalArchiveLogicalBytes,
    archiveRecordCounts: finalArchiveCounts,
    peakMemory,
  };
  try {
    if (verifyPersistence && !runtimeException) {
      const adapter = sqliteCtx ? sqliteCtx.adapter : new InMemoryStorageAdapter();
      const sStart = Date.now();
      await world.saveWorld(adapter);
      const saveMs = Date.now() - sStart;
      const beforeDigest = digestWorldState(world);

      // Measure ordinary save with 0 new archived records
      const ordStart = Date.now();
      await world.saveWorld(adapter);
      const ordinarySaveMs = Date.now() - ordStart;

      const { world: reloaded } = await createEngineWorld(repoRoot, dbPath, seed);
      const lStart = Date.now();
      await reloaded.loadWorld(adapter);
      const loadMs = Date.now() - lStart;
      const afterDigest = digestWorldState(reloaded);

      let storageStats = null;
      let physicalDb = null;
      let archiveIntegrity = null;
      if (sqliteCtx) {
        storageStats = await sqliteCtx.repo.getCareerStorageStats(sqliteCtx.careerId);
        physicalDb = measurePhysicalDbBytes(dbPath);
        const completedSeasonLabels = seasonSummaries.map((s) => s.completedSeasonLabel);
        const sampleSeasons = Array.from(new Set([
          completedSeasonLabels[0],
          completedSeasonLabels[Math.floor(completedSeasonLabels.length / 2)],
          completedSeasonLabels[completedSeasonLabels.length - 1],
        ].filter(Boolean)));
        const seasonChecks = [];
        for (const sLabel of sampleSeasons) {
          const qStart = Date.now();
          const fixRows = await sqliteCtx.repo.queryArchivedFixtures(sqliteCtx.careerId, { season: sLabel, limit: 5 });
          const qMs = Date.now() - qStart;
          const ev = fixRows.length > 0 ? await sqliteCtx.repo.getArchivedFixtureEvents(sqliteCtx.careerId, fixRows[0].fixtureId) : null;
          seasonChecks.push({ season: sLabel, sampleCount: fixRows.length, queryMs: qMs, hasEvents: Boolean(ev && ev.matchEventsJson?.length > 0) });
        }
        archiveIntegrity = { sampleSeasons: seasonChecks };
      }

      const match = beforeDigest.sha256 === afterDigest.sha256;
      persistenceResult = {
        verified: true,
        skipped: false,
        backend: sqliteCtx ? 'sqlite' : 'in-memory',
        match,
        saveMs,
        ordinarySaveMs,
        loadMs,
        snapshotBytes: finalSnapBytes,
        activeSnapshotBytes: storageStats ? storageStats.activeSnapshotBytes : finalActiveSnapBytes,
        archiveLogicalBytes: storageStats ? storageStats.totalLogicalArchiveBytes : finalArchiveLogicalBytes,
        storageStats,
        physicalDb,
        archiveIntegrity,
        archiveRecordCounts: storageStats ? {
          fixtureEvents: storageStats.fixtureArchiveCount,
          managerLogs: storageStats.managerLogArchiveCount,
          transactions: storageStats.transactionArchiveCount,
        } : finalArchiveCounts,
        peakMemory,
        before: beforeDigest.summary,
        after: afterDigest.summary,
      };
      if (!match) {
        invTracker.recordViolation({
          ruleId: 'PERSISTENCE_RELOAD_MISMATCH',
          season: world.currentSeason,
          date: prevDateIso,
          expected: JSON.stringify(beforeDigest.summary),
          actual: JSON.stringify(afterDigest.summary),
        });
      }
    }
  } finally {
    if (sqliteCtx) {
      await sqliteCtx.prisma.$disconnect();
    }
  }

  // Deterministic replay verification (14-day replay with identical seed)
  let determinismResult = { verified: false, skipped: !verifyDeterminism, match: null };
  if (verifyDeterminism && !runtimeException) {
    const { world: w1 } = await createEngineWorld(repoRoot, dbPath, seed);
    const { world: w2 } = await createEngineWorld(repoRoot, dbPath, seed);
    for (let d = 0; d < 14; d++) {
      await w1.advanceDay();
      await w2.advanceDay();
    }
    const d1 = digestWorldState(w1);
    const d2 = digestWorldState(w2);
    determinismResult = {
      verified: true,
      skipped: false,
      daysCompared: 14,
      match: d1.sha256 === d2.sha256,
      digest1: d1.summary,
      digest2: d2.summary,
    };
    if (!determinismResult.match) {
      invTracker.recordViolation({
        ruleId: 'DETERMINISTIC_REPLAY_MISMATCH',
        season: w1.currentSeason,
        date: prevDateIso,
        expected: d1.sha256,
        actual: d2.sha256,
      });
    }
  }

  const completedFixturesList = world.fixtures.filter((f) => f.status === 'COMPLETED');
  const uniqueCompletedFixtureIds = new Set(completedFixturesList.map((f) => f.id));
  const currentSeasonFixtures = world.fixtures.filter((f) => f.season === world.currentSeason);
  const completedSeasonFixtures = completedFixturesList.filter((f) => f.season !== world.currentSeason);
  const totalMatchesSimulated = completedFixturesList.length;
  const totalDurationMs = Date.now() - startMs;
  return {
    config: { seasons, mode, profile, seed, clubId, maxDayLimit, verifyPersistence, verifyDeterminism, failFast },
    initializationSummary,
    finalEconomySnapshot: typeof world.computeWorldEconomySnapshot === 'function' ? world.computeWorldEconomySnapshot() : null,
    fixtureAccounting: {
      completedSeasonsCount: completedSeasons,
      currentInProgressSeason: world.currentSeason,
      completedSeasonFixtures: completedSeasonFixtures.length,
      inProgressSeasonCompleted: currentSeasonFixtures.filter((f) => f.status === 'COMPLETED').length,
      inProgressSeasonScheduled: currentSeasonFixtures.filter((f) => f.status === 'SCHEDULED').length,
      uniqueCompletedFixtures: uniqueCompletedFixtureIds.size,
      replayedFixtureCount: completedFixturesList.length - uniqueCompletedFixtureIds.size,
      postponedFixtures: world.fixtures.filter((f) => f.status === 'POSTPONED').length,
      blockedFixtures: world.blockedFixtures?.length ?? 0,
    },
    fallbackStats: {
      legalMatchesCount: world.legalMatchesCount ?? totalMatchesSimulated,
      blockedFixturesCount: world.blockedFixtures?.length ?? 0,
      blockedSample: (world.blockedFixtures || []).slice(0, 15),
      fixtureStatusTotals: {
        total: world.fixtures.length,
        completed: world.fixtures.filter((f) => f.status === 'COMPLETED').length,
        scheduled: world.fixtures.filter((f) => f.status === 'SCHEDULED').length,
        postponed: world.fixtures.filter((f) => f.status === 'POSTPONED').length,
        cancelled: world.fixtures.filter((f) => f.status === 'CANCELLED').length,
        abandoned: world.fixtures.filter((f) => f.status === 'ABANDONED').length,
      },
      fallbackMatchesCount: world.fallbackMatchesCount ?? 0,
      fallbackPlayersSynthesized: world.fallbackPlayersSynthesized ?? 0,
      sampleEvents: (world.fallbackEvents || []).slice(0, 15),
    },
    dbPath,
    careerId: sqliteCtx ? sqliteCtx.careerId : null,
    simulatedDays,
    calendarTransitions,
    completedSeasons,
    totalMatchesSimulated,
    marketTotals,
    timedOut,
    interrupted,
    runtimeException,
    seasonSummaries,
    metricsHistory,
    invariantSummary: {
      checksPassed: invTracker.checksPassed,
      checksFailed: invTracker.checksFailed,
      findingsCount: invTracker.findings.length,
    },
    findings: invTracker.findings,
    persistenceResult,
    determinismResult,
    performance: {
      totalDurationMs,
      daysPerSecond: totalDurationMs > 0 ? Number(((simulatedDays / totalDurationMs) * 1000).toFixed(2)) : 0,
      matchesPerSecond: totalDurationMs > 0 ? Number(((totalMatchesSimulated / totalDurationMs) * 1000).toFixed(2)) : 0,
      peakHeapBytes: process.memoryUsage().heapUsed,
      peakRssBytes: process.memoryUsage().rss,
    },
  };
}
