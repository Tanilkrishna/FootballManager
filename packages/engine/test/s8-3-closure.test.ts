import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient, SqliteWorldRepository } from '../../db/dist/index.js';
import { prepareTestDatabase, cleanupTestDatabase } from '../../db/dist/testing.js';
import {
  FootballWorld,
  SqliteStorageAdapter,
  YouthAcademyEngine,
  OrganizationFinanceEngine,
} from '../dist/index.js';
import type { SimClub, SimCompetition, SimPlayer } from '../dist/index.js';

const WORKER_IDS: string[] = [];

function makeTempDbUrl(label: string): string {
  const workerId = `s8_3_${label}_${Date.now()}`;
  WORKER_IDS.push(workerId);
  return prepareTestDatabase({ workerId });
}

test.after(() => {
  for (const id of WORKER_IDS) {
    try {
      cleanupTestDatabase(id);
    } catch {
      // ignore cleanup lock
    }
  }
});

function makeMinimalClub(id: string, name: string): SimClub {
  return {
    id,
    name,
    shortName: name.slice(0, 3).toUpperCase(),
    competitionId: 'GB1',
    reputation: 75,
    primaryColor: '#111111',
    secondaryColor: '#ffffff',
    balanceEur: 25_000_000,
    transferBudgetEur: 10_000_000,
    weeklyWageBudgetEur: 500_000,
  };
}

function makeMinimalComp(): SimCompetition {
  return {
    id: 'GB1',
    name: 'Premier League',
    country: 'England',
    type: 'LEAGUE',
    tier: 1,
    reputation: 95,
  };
}

function makeMinimalPlayer(id: string, clubId: string, dob: string, provenanceJson?: string): SimPlayer {
  return {
    id,
    clubId,
    name: `Player ${id}`,
    primaryPosition: 'CM',
    overallRating: 72,
    potentialRating: 76,
    condition: 100,
    cumulativeFatigue: 0,
    matchSharpness: 80,
    progressionXp: 10,
    dateOfBirth: dob,
    nationality: 'England',
    wageWeeklyEur: 15_000,
    marketValueEur: 2_000_000,
    provenanceJson: provenanceJson ?? null,
    attributes: {
      pace: 70,
      acceleration: 71,
      stamina: 74,
      strength: 68,
      agility: 72,
      finishing: 65,
      shotPower: 69,
      longShots: 66,
      passing: 75,
      vision: 74,
      crossing: 68,
      dribbling: 73,
      ballControl: 76,
      tackling: 67,
      marking: 66,
      interceptions: 69,
      positioning: 71,
      decisions: 72,
      composure: 73,
      reflexes: 20,
      handling: 20,
      diving: 20,
      kicking: 30,
    },
  };
}

test('S8.3-1: Retired player attributes & provenance are archived losslessly to career_player_archives and rollback-safe', async () => {
  const url = makeTempDbUrl('hist_retire');
  process.env.DATABASE_URL = url;
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const repo = new SqliteWorldRepository(prisma);
  await repo.ensureSaveGameTable();
  await repo.ensureArchiveTables();

  const comp = makeMinimalComp();
  const club = makeMinimalClub('c1', 'Archive FC');
  const provenance = JSON.stringify({ isSynthetic: true, provenance: 'SIMULATION_GENERATED_YOUTH', trainingHistory: [{ season: '2024/2025', focus: 'PLAYMAKING', weeksTrained: 12, totalXpGained: 120 }] });
  const veteran = makeMinimalPlayer('p_vet', 'c1', '1984-01-01', provenance);
  veteran.isRetired = true;
  veteran.retiredAt = '2025-05-20';
  veteran.clubId = undefined;

  const world = new FootballWorld([comp], [club], [veteran], [], {
    seed: 101,
    initialDate: new Date('2025-05-21'),
    initializationProfile: 'minimal',
  });
  const adapter = new SqliteStorageAdapter(repo, 'career_s83_hist');
  await world.saveWorld(adapter);

  assert.equal(veteran.isArchived, true, 'Retired player must be marked archived only after SQLite commit');
  const archived = await repo.getArchivedPlayer('career_s83_hist', 'p_vet', 'RETIRED_PLAYER');
  assert.ok(archived, 'Retired player record must exist in career_player_archives');
  const parsed = JSON.parse(archived.payloadJson);
  assert.equal(parsed.attributes.passing, 75, 'Retired player attributes must be preserved losslessly');
  assert.equal(parsed.provenanceJson, provenance, 'Retired player provenanceJson must be preserved losslessly');

  // Reloaded active snapshot evicts archived retired player while preserving full record in career_player_archives
  const reloaded = new FootballWorld([comp], [], [], [], { seed: 101 });
  await reloaded.loadWorld(adapter);
  const stub = reloaded.players.find((p) => p.id === 'p_vet');
  assert.equal(stub, undefined, 'Evicted retired player is omitted from active snapshot while preserved in archive');

  await prisma.$disconnect();
});

test('S8.3-2: Academy promotion preserves trainingHistory, developmentHistory & clones attributes without shared reference', () => {
  const club = makeMinimalClub('c2', 'Academy FC');
  const academy = YouthAcademyEngine.createEmptyAcademyState('c2');
  YouthAcademyEngine.runAnnualYouthIntake({
    academy,
    club,
    season: '2024/2025',
    dateStr: '2024-07-01',
    infra: {
      clubId: 'c2',
      trainingFacilities: 5,
      youthFacilities: 5,
      youthRecruitment: 5,
      medicalFacilities: 5,
      analysisFacilities: 5,
      scoutingNetworkLevel: 5,
      activeProjects: [],
    },
    staffEffects: {
      trainingQualityMult: 1,
      injuryRecoveryMult: 1,
      injuryPreventionMult: 1,
      youthIntakeQualityBonus: 0,
      scoutingAccuracyBonus: 0,
      tacticalReadinessBonus: 0,
    },
    seed: 42,
  });
  const prospect = academy.players[0];
  prospect.dateOfBirth = '2008-01-01';
  prospect.trainingHistory.push({
    season: '2024/2025',
    focus: 'BALANCED',
    weeksTrained: 20,
    totalXpGained: 250,
  });
  const origPace = prospect.attributes.pace;
  const existingPlayers: SimPlayer[] = [];

  const res = YouthAcademyEngine.promoteAcademyPlayer({
    academy,
    playerId: prospect.id,
    dateStr: '2025-03-01',
    existingPlayers,
  });

  assert.equal(res.success, true, `Promotion failed: ${res.reason}`);
  assert.ok(res.promotedPlayer);
  assert.equal(prospect.status, 'PROMOTED');
  assert.ok(prospect.trainingHistory.length > 0, 'Academy player trainingHistory must not be wiped on promotion');
  assert.equal(prospect.attributes.pace, origPace, 'Academy player attributes must not be wiped to {} as any');

  // Verify no shared reference between academy record and senior player
  res.promotedPlayer!.attributes.pace = 99;
  assert.equal(prospect.attributes.pace, origPace, 'Mutating senior player attributes must not mutate academy record');

  const prov = JSON.parse(res.promotedPlayer!.provenanceJson!);
  assert.ok(Array.isArray(prov.trainingHistory) && prov.trainingHistory.length > 0, 'Promoted provenanceJson must preserve trainingHistory');
  assert.ok(
    prov.developmentHistory.some((d: any) => d.note === 'Promoted to first-team squad'),
    'Promoted provenanceJson must include promotion developmentHistory note'
  );
});

test('S8.3-3: Durable financial idempotency prevents duplicate charges after bounded cache eviction & save/reload', async () => {
  const url = makeTempDbUrl('fin_idem');
  process.env.DATABASE_URL = url;
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const repo = new SqliteWorldRepository(prisma);
  await repo.ensureSaveGameTable();
  await repo.ensureArchiveTables();

  const comp = makeMinimalComp();
  const club = makeMinimalClub('c3', 'Idempotent FC');
  const p1 = makeMinimalPlayer('p1', 'c3', '2000-01-01');
  const world = new FootballWorld([comp], [club], [p1], [], {
    seed: 202,
    initialDate: new Date('2024-07-31'),
    initializationProfile: 'autonomous',
  });

  const adapter = new SqliteStorageAdapter(repo, 'career_s83_idem');
  // Advance 1 day (triggers 2024-08 monthly revenues/maintenance + weekly payroll)
  await world.advanceDay();
  await world.saveWorld(adapter);

  const keysInDb = await repo.getFinancialIdempotencyKeys('career_s83_idem');
  assert.ok(keysInDb.length > 0, 'Durable financial idempotency keys must be persisted in SQLite');

  const org = (world as any)._clubOrgState;
  const balanceBeforeReplay = world.transferMarket.finances.getFinances('c3')!.balanceEur;

  // Simulate complete eviction of bounded in-memory caches
  org.idempotency.processedSponsorshipKeys = [];
  org.idempotency.processedBroadcastKeys = [];
  org.idempotency.processedMaintenanceKeys = [];
  org.idempotency.processedPlayerPayrollWeeks = [];

  // Reload into a fresh world from SQLite and replay the exact same month/week events
  const reloaded = new FootballWorld([comp], [], [], [], { seed: 202 });
  await reloaded.loadWorld(adapter);
  const reloadedOrg = (reloaded as any)._clubOrgState;
  reloadedOrg.idempotency.processedSponsorshipKeys = [];
  reloadedOrg.idempotency.processedBroadcastKeys = [];
  reloadedOrg.idempotency.processedMaintenanceKeys = [];
  reloadedOrg.idempotency.processedPlayerPayrollWeeks = [];

  const revRes = OrganizationFinanceEngine.processMonthlyRevenues(
    'c3',
    '2024-08',
    '2024-08-01',
    reloadedOrg.financialProfilesByClub['c3'],
    reloaded.transferMarket.finances,
    reloadedOrg.idempotency,
    (reloaded as any)._durableIdempotencyGuard
  );
  const maintRes = OrganizationFinanceEngine.processMonthlyMaintenance(
    'c3',
    '2024-08',
    '2024-08-01',
    reloadedOrg.infrastructureByClub['c3'],
    reloadedOrg.stadiumOpsByClub['c3'],
    reloaded.transferMarket.finances,
    reloadedOrg.idempotency,
    (reloaded as any)._durableIdempotencyGuard
  );

  assert.equal(revRes.sponsorshipPaid, 0, 'Sponsorship must not double-pay after cache eviction + reload');
  assert.equal(revRes.broadcastingPaid, 0, 'Broadcasting must not double-pay after cache eviction + reload');
  assert.equal(maintRes, 0, 'Maintenance must not double-charge after cache eviction + reload');
  assert.equal(
    reloaded.transferMarket.finances.getFinances('c3')!.balanceEur,
    balanceBeforeReplay,
    'Club balance must remain identical after replayed evicted events'
  );

  await prisma.$disconnect();
});
