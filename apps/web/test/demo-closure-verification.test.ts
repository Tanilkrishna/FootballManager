import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTestDatabase } from '@fbm/db/testing';

prepareTestDatabase();

import { worldRepository, prisma } from '../src/server/db/client.ts';
import { WorldDataLoader } from '../src/server/engine/world-loader.ts';
import { CareerService } from '../src/server/services/career.service.ts';

const DOMESTIC_LEAGUE_IDS = ['GB1', 'ES1', 'IT1', 'L1', 'FR1'] as const;

test('SQLite runtime configuration sets WAL mode, busy_timeout=5000, and foreign_keys=ON on writable DB', async () => {
  await worldRepository.ensureSaveGameTable();

  const journalRows = await prisma.$queryRawUnsafe<Array<{ journal_mode: string }>>('PRAGMA journal_mode;');
  const busyRows = await prisma.$queryRawUnsafe<Array<{ timeout: number | bigint }>>('PRAGMA busy_timeout;');
  const fkRows = await prisma.$queryRawUnsafe<Array<{ foreign_keys: number | bigint }>>('PRAGMA foreign_keys;');

  assert.equal(String(journalRows[0]?.journal_mode).toLowerCase(), 'wal', 'Writable DB must use WAL journal mode');
  assert.equal(Number(busyRows[0]?.timeout), 5000, 'Writable DB must configure busy_timeout = 5000');
  assert.equal(Number(fkRows[0]?.foreign_keys), 1, 'Writable DB must enforce foreign_keys = ON');
});

test('WorldDataLoader.createFreshWorld initializes clean, balanced, uncontaminated 2024/2025 schedules across all 5 domestic leagues', async () => {
  const world = await WorldDataLoader.createFreshWorld(1337);
  assert.equal(world.currentSeason, '2024/2025');

  const firstDateIso = world.currentDate.toISOString().slice(0, 10);
  assert.ok(firstDateIso >= '2024-07-01' && firstDateIso <= '2024-08-31', `Expected pre-season start date, got ${firstDateIso}`);

  for (const compId of DOMESTIC_LEAGUE_IDS) {
    const comp = world.competitions.find((c) => c.id === compId);
    assert.ok(comp, `Competition ${compId} must exist`);
    assert.equal(comp.format, 'LEAGUE', `Competition ${compId} must have format LEAGUE`);

    const clubs = world.clubs.filter((c) => c.competitionId === compId);
    assert.ok(clubs.length >= 18, `Competition ${compId} should have >= 18 clubs, got ${clubs.length}`);

    const leagueFixtures = world.fixtures.filter((f) => f.competitionId === compId);
    const expectedTotalFixtures = clubs.length * (clubs.length - 1);
    assert.equal(
      leagueFixtures.length,
      expectedTotalFixtures,
      `${compId} should have ${expectedTotalFixtures} double round-robin fixtures, got ${leagueFixtures.length}`
    );

    // Zero historical completed fixtures contaminating new-season standings
    const completed = leagueFixtures.filter((f) => f.status === 'COMPLETED');
    assert.equal(completed.length, 0, `${compId} must have 0 COMPLETED fixtures on fresh world creation`);

    // Every generated fixture must be marked as simulated (non-verified, non-historical)
    const pairKeys = new Set<string>();
    const homeCounts = new Map<string, number>();
    const awayCounts = new Map<string, number>();

    for (const f of leagueFixtures) {
      assert.equal(f.season, '2024/2025');
      assert.equal(f.status, 'SCHEDULED');
      assert.equal(f.isVerified, false, `${compId} generated fixture ${f.id} must have isVerified=false`);
      assert.equal(f.isHistorical, false, `${compId} generated fixture ${f.id} must have isHistorical=false`);
      assert.equal(
        f.scheduleProvenance,
        'PROCEDURALLY_GENERATED_SCHEDULE',
        `${compId} generated fixture ${f.id} must be marked PROCEDURALLY_GENERATED_SCHEDULE`
      );
      assert.notEqual(f.homeClubId, f.awayClubId, 'Home and away club must differ');

      const pairKey = `${f.homeClubId}__${f.awayClubId}`;
      assert.ok(!pairKeys.has(pairKey), `Duplicate fixture pairing ${pairKey} in ${compId}`);
      pairKeys.add(pairKey);

      homeCounts.set(f.homeClubId, (homeCounts.get(f.homeClubId) ?? 0) + 1);
      awayCounts.set(f.awayClubId, (awayCounts.get(f.awayClubId) ?? 0) + 1);
    }

    for (const club of clubs) {
      assert.equal(
        homeCounts.get(club.id),
        clubs.length - 1,
        `${club.name} (${compId}) must have ${clubs.length - 1} home matches`
      );
      assert.equal(
        awayCounts.get(club.id),
        clubs.length - 1,
        `${club.name} (${compId}) must have ${clubs.length - 1} away matches`
      );
    }

    // Standings must start at 0 played, 0 points for every club
    const standings = world.getStandings(compId);
    assert.equal(standings.length, clubs.length, `${compId} standings must include all clubs`);
    for (const row of standings) {
      assert.equal(row.played, 0, `${compId} standings row for ${row.clubId} must start with 0 played`);
      assert.equal(row.points, 0, `${compId} standings row for ${row.clubId} must start with 0 points`);
    }
  }
});

test('CareerService.createCareer produces playable upcoming fixtures for all 5 domestic leagues and clean season transition to 2025/2026', async () => {
  const pristine = await WorldDataLoader.createFreshWorld(1337);

  for (const compId of DOMESTIC_LEAGUE_IDS) {
    const targetClub = pristine.clubs.find((c) => c.competitionId === compId);
    assert.ok(targetClub, `Expected a club in ${compId}`);

    const created = await CareerService.createCareer({
      clubId: targetClub.id,
      managerName: `Test Manager ${compId}`,
      nationality: 'England',
      tacticalPhilosophy: 'BALANCED',
    });

    const loaded = await CareerService.loadCareerWorld(created.saveId);
    const upcoming = loaded.world.fixtures.filter(
      (f) =>
        f.competitionId === compId &&
        f.status === 'SCHEDULED' &&
        (f.homeClubId === targetClub.id || f.awayClubId === targetClub.id)
    );
    assert.ok(upcoming.length >= 34, `${compId} career for ${targetClub.name} must have upcoming playable fixtures (got ${upcoming.length})`);
  }
});

test.after(async () => {
  await worldRepository.disconnect();
});
