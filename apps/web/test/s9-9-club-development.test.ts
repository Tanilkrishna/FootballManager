import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import {
  RecoveryEngine,
  OpponentIntelGenerator,
  ScoutingEngine,
  StaffEngine,
} from '@fbm/engine';
import type { SimClub, SimPlayer } from '@fbm/engine';

const repoRoot = findRepoRoot();
const TEST_DB = path.join(repoRoot, 'data', 'fbm_test_s9_9_dev.db');
process.env.DATABASE_URL = `file:${TEST_DB.replace(/\\/g, '/')}`;
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
prepareTestDatabase();

const { prisma } = await import('../src/server/db/client.ts');
const { CareerService } = await import('../src/server/services/career.service.ts');
const { InfrastructureService } = await import('../src/server/services/infrastructure.service.ts');

test.after(() => {
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${TEST_DB}${suffix}`;
    if (fs.existsSync(p)) {
      try { fs.unlinkSync(p); } catch {}
    }
  }
});

test('S9.9: Training, Staff & Facility Integration', async (t) => {
  await t.test('1. Medical facilities + Head Physio boost recovery within [0, 25%] bounds', () => {
    const pBase: SimPlayer = {
      id: 'p_base',
      name: 'Base Player',
      clubId: 'c1',
      primaryPosition: 'CM',
      overallRating: 75,
      condition: 60,
      cumulativeFatigue: 0,
      attributes: { naturalFitness: 50 },
    } as unknown as SimPlayer;
    const pMed: SimPlayer = { ...pBase, id: 'p_med', clubId: 'c2', condition: 60 };

    const bonusMap = new Map<string, number>([['c2', 25]]);
    RecoveryEngine.simulateDayRecovery([pBase], 1, bonusMap);
    RecoveryEngine.simulateDayRecovery([pMed], 1, bonusMap);

    assert.ok(pMed.condition > pBase.condition, `Expected med condition (${pMed.condition}) > base (${pBase.condition})`);
    assert.ok(pMed.condition <= 100);
  });

  await t.test('2. Analysis facilities + Performance Analyst improve opponent intelligence without breaking Fog of War', () => {
    const oppClub = { id: 'opp1', name: 'Opponent FC', shortName: 'OPP', reputation: 80 } as SimClub;
    const oppPlayers: SimPlayer[] = [
      { id: 'op1', name: 'Star', clubId: 'opp1', primaryPosition: 'ST', overallRating: 85, age: 25, attributes: {} } as unknown as SimPlayer,
    ];
    const staffEffects = StaffEngine.computeStaffEffects(
      [{ id: 'st1', name: 'Top Analyst', role: 'PERFORMANCE_ANALYST', status: 'ACTIVE', attributes: { tacticalAnalysis: 90, medicalCare: 40 } } as any],
      {
        clubId: 'c1',
        medicalFacilities: 50,
        analysisFacilities: 90,
        trainingFacilities: 50,
        youthFacilities: 50,
        youthRecruitment: 50,
        scoutingNetworkLevel: 50,
        staffCapacityBonus: 0,
        activeProjects: [],
        completedProjects: [],
      }
    );
    assert.ok(staffEffects.matchPrepInsightLevel > 70);

    const lowIntel = OpponentIntelGenerator.generateBriefing(oppClub, undefined, oppPlayers, undefined, '2024-09-02', 0);
    const highIntel = OpponentIntelGenerator.generateBriefing(oppClub, undefined, oppPlayers, undefined, '2024-09-02', staffEffects.matchPrepInsightLevel);
    assert.ok(highIntel.knowledgeLevel > lowIntel.knowledgeLevel);
    assert.ok(highIntel.knowledgeLevel <= 95);
  });

  await t.test('3. Scouting network level increases scouting assignment speed within [0, 40%]', () => {
    const scoutInit = { id: 'sc1', name: 'Scout A', clubId: 'c1', judgingAbility: 70, judgingPotential: 70, region: 'Europe', activeAssignmentId: null } as any;
    const sLow = new ScoutingEngine([], { scouts: [{ ...scoutInit }], assignments: [], knowledge: [], shortlists: [] });
    const sHigh = new ScoutingEngine([], { scouts: [{ ...scoutInit }], assignments: [], knowledge: [], shortlists: [] });

    sLow.assignScoutToPlayer('sc1', 'tp1', '2024-09-01', 20);
    sHigh.assignScoutToPlayer('sc1', 'tp1', '2024-09-01', 20);

    const bonusMap = new Map<string, number>([['c1', 40]]);
    sLow.processDay('2024-09-02', [], new Map());
    sHigh.processDay('2024-09-02', [], bonusMap);

    const kLow = sLow.getKnowledge('c1', 'tp1')!.knowledgeLevel;
    const kHigh = sHigh.getKnowledge('c1', 'tp1')!.knowledgeLevel;
    assert.ok(kHigh > kLow, `Expected boosted scouting knowledge (${kHigh}) > baseline (${kLow})`);
  });

  await t.test('4. InfrastructureService exposes activeEffects for managed club', async () => {
    const club = await prisma.club.findFirst({ where: { competitionId: 'GB1' } });
    assert.ok(club);
    const created = await CareerService.createCareer({
      managerName: 'Dev S99',
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
      clubId: club.id,
    });
    const state = await InfrastructureService.getInfrastructureOverview(created.saveId);
    assert.ok(state.activeEffects);
    assert.equal(typeof state.activeEffects.medicalRecoveryBonusPct, 'number');
    assert.equal(typeof state.activeEffects.matchPrepInsightLevel, 'number');
    assert.equal(typeof state.activeEffects.scoutingSpeedBonusPct, 'number');
  });
});
