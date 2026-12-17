import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTestDatabase, cleanupTestDatabase } from '@fbm/db/testing';

const testDbPath = prepareTestDatabase({ workerId: `s11_c3_parity_${Date.now()}` });

const { prisma, worldRepository } = await import('../src/server/db/client.ts');
const {
  FootballWorld,
  RoundRobinGenerator,
  SeasonCalendar,
  SqliteStorageAdapter,
  LegacyAchievementsEngine,
} = await import('@fbm/engine');
const { ArchivesService } = await import('../src/server/services/archives.service.ts');

test.after(async () => {
  await prisma.$disconnect();
  cleanupTestDatabase(testDbPath);
});

function createParityWorld(seed: number) {
  const comp = {
    id: 'GB1', name: 'Premier League', code: 'PL', country: 'England',
    tier: 1, reputation: 90, format: 'LEAGUE' as const, teamsCount: 4,
    relegationSlots: 1, promotionSlots: 0, continentalSlots: 1, active: true,
  };
  const clubs = Array.from({ length: 4 }, (_, i) => ({
    id: `c_${i + 1}`, name: `Club ${i + 1}`, shortName: `C${i + 1}`,
    competitionId: 'GB1', reputation: 70 + i * 3,
    balanceEur: 25_000_000, transferBudgetEur: 10_000_000, weeklyWageBudgetEur: 500_000,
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
  const world = new FootballWorld([comp], clubs, players, fixtures, {
    seed,
    initialDate: new Date(Date.UTC(2024, 7, 1)),
    initialSeason: '2024/2025',
    initializationProfile: 'career',
    humanClubs: ['c_1'],
  });
  world.getOrHydrateCareerState({
    managerName: 'Parity Mgr',
    managerNationality: 'England',
    tacticalPhilosophy: 'BALANCED',
    clubId: 'c_1',
  });
  return world;
}

test('S11.C3: Pre-eviction vs post-eviction parity across retired players, fixtures, finances, manager history, and Hall of Fame', async () => {
  const saveId = `s11_c3_parity_${Date.now()}`;
  const world = createParityWorld(2026);
  const adapter = new SqliteStorageAdapter(worldRepository, saveId);

  // Advance full season 2024/2025 -> 2025/2026
  await world.advanceSeason();

  // Force a player retirement + record pre-eviction snapshots
  const retP = world.players.find((p) => p.id === 'c_1_p_15')!;
  retP.isRetired = true;
  retP.retiredAt = '2025-07-01';
  retP.clubId = undefined;
  world.transferMarket.contracts.terminateContract('c_1_p_15');

  const preBalance = world.clubs.find((c) => c.id === 'c_1')!.balanceEur;
  const preState = world.serializeWorld().careerState!;
  const preCareerHistoryLen = preState.careerHistory.length;
  const preHof = LegacyAchievementsEngine.computeHallOfFameSummary(
    preState.careerHistory,
    preState.achievements,
    preState.humanManager
  );

  // Save (triggers archive + eviction of prior-season fixtures & retired player)
  await world.saveWorld(adapter);

  // Post-eviction reload
  const reloaded = new FootballWorld([], [], [], [], { seed: 1 });
  await reloaded.loadWorld(adapter);
  const relSerialized = reloaded.serializeWorld();

  assert.equal(reloaded.clubs.find((c) => c.id === 'c_1')!.balanceEur, preBalance);
  assert.equal(relSerialized.careerState!.careerHistory.length, preCareerHistoryLen);
  const postHof = LegacyAchievementsEngine.computeHallOfFameSummary(
    relSerialized.careerState!.careerHistory,
    relSerialized.careerState!.achievements,
    relSerialized.careerState!.humanManager
  );
  assert.deepEqual(postHof, preHof);

  // Verify evicted retired player & prior-season fixtures are fully resolvable via ArchivesService
  const archPlayerRes = await ArchivesService.query(saveId, { type: 'players', limit: 50 });
  assert.ok(archPlayerRes.items!.some((p: any) => p.playerId === 'c_1_p_15'));

  const archFixRes = await ArchivesService.query(saveId, { type: 'fixtures', season: '2024/2025', limit: 50 });
  assert.ok(archFixRes.count! >= 12);
  const firstFixId = (archFixRes.items![0] as any).fixtureId;
  const fullEv = await worldRepository.getArchivedFixtureEvents(saveId, firstFixId);
  assert.ok(fullEv && fullEv.matchEventsJson.length > 0);

  // Verify storage stats report active, encoded, logical, and physical sizes separately
  const statsRes = await ArchivesService.query(saveId, { type: 'stats' });
  assert.ok(statsRes.stats!.activeSnapshotBytes > 0);
  assert.ok(statsRes.stats!.physicalDbBytes > 0);
});
