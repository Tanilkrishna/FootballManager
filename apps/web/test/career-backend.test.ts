import test from 'node:test';
import assert from 'node:assert';
import { ClubService } from '../src/server/services/club.service.ts';
import { CareerService } from '../src/server/services/career.service.ts';
import { DashboardService } from '../src/server/services/dashboard.service.ts';
import { createCareerSchema } from '../src/lib/validation.ts';

test('Backend Service Test Suite: Clubs, Career Initialization, Save Isolation & Advance Day', async (t) => {
  let createdSaveId: string | null = null;
  let selectedClubId: string | null = null;

  await t.test('1. ClubService: lists real clubs from SQLite with filters and pagination', async () => {
    const result = await ClubService.listClubs({
      sortBy: 'reputation',
      sortOrder: 'desc',
      page: 1,
      limit: 10,
    });

    assert.ok(result.total >= 100, `Expected 100+ clubs in database, got ${result.total}`);
    assert.strictEqual(result.clubs.length, 10, 'Should return exactly 10 clubs for page 1 limit 10');
    assert.ok(result.availableCompetitions.length >= 5, 'Should have multiple competitions');
    assert.ok(result.availableCountries.length >= 4, 'Should have multiple countries');

    const firstClub = result.clubs[0];
    assert.ok(firstClub.name, 'Club must have a name');
    assert.ok(firstClub.squadSize > 0, 'Club must have players in squad');
    assert.ok(firstClub.squadValueEur > 0, 'Club squad value must be positive');
    assert.ok(firstClub.transferBudgetEur > 0, 'Club transfer budget must be positive');

    selectedClubId = firstClub.id;
  });

  await t.test('2. ClubService: retrieves detailed club information and real squad players', async () => {
    assert.ok(selectedClubId, 'Selected club ID must exist');
    const details = await ClubService.getClubDetails(selectedClubId);

    assert.ok(details, 'Club details must not be null');
    assert.strictEqual(details.club.id, selectedClubId);
    assert.ok(details.squad.length > 0, 'Squad must contain real players');

    const topPlayer = details.squad[0];
    assert.ok(topPlayer.name, 'Player must have a name');
    assert.ok(topPlayer.overallRating >= 40 && topPlayer.overallRating <= 99, 'Player rating in 1-100 range');
    assert.ok(topPlayer.wageWeeklyEur >= 0, 'Player weekly wage must be non-negative');
  });

  await t.test('3. ClubService: returns null for non-existent club ID', async () => {
    const details = await ClubService.getClubDetails('non_existent_club_999999');
    assert.strictEqual(details, null, 'Must return null for unknown club ID');
  });

  await t.test('4. Validation: rejects invalid manager profile inputs', () => {
    // Blank name
    assert.throws(() => {
      createCareerSchema.parse({
        managerName: '   ',
        nationality: 'England',
        tacticalPhilosophy: 'GEGENPRESS',
        clubId: selectedClubId,
      });
    }, /at least 2 characters/);

    // Invalid nationality
    assert.throws(() => {
      createCareerSchema.parse({
        managerName: 'Alex Ferguson',
        nationality: 'Atlantis',
        tacticalPhilosophy: 'GEGENPRESS',
        clubId: selectedClubId,
      });
    }, /valid nationality/);

    // Invalid philosophy
    assert.throws(() => {
      createCareerSchema.parse({
        managerName: 'Alex Ferguson',
        nationality: 'Scotland',
        tacticalPhilosophy: 'TOTAL_CHAOS_BALL',
        clubId: selectedClubId,
      });
    }, /valid tactical philosophy/);
  });

  await t.test('5. CareerService: initializes career, sets human control, and persists atomically', async () => {
    const initResult = await CareerService.createCareer({
      managerName: 'Arsène Wenger',
      nationality: 'France',
      tacticalPhilosophy: 'TIKI_TAKA',
      clubId: selectedClubId!,
    });

    assert.ok(initResult.saveId, 'Save ID must be generated');
    assert.strictEqual(initResult.manager.name, 'Arsène Wenger');
    assert.strictEqual(initResult.manager.nationality, 'France');
    assert.strictEqual(initResult.manager.tacticalPhilosophy, 'TIKI_TAKA');
    assert.strictEqual(initResult.club.id, selectedClubId);

    createdSaveId = initResult.saveId;
  });

  await t.test('6. CareerService: reloads saved career and confirms human control persistence', async () => {
    assert.ok(createdSaveId, 'Save ID must exist');
    const { world, metadata } = await CareerService.loadCareerWorld(createdSaveId);

    assert.strictEqual(metadata.managerName, 'Arsène Wenger');
    assert.strictEqual(metadata.clubId, selectedClubId);
    assert.ok(world.isHumanControlled(selectedClubId!), 'Human control must be preserved upon reload');
  });

  await t.test('7. Save Isolation: creating another career does not overwrite existing career', async () => {
    const secondCareer = await CareerService.createCareer({
      managerName: 'Pep Guardiola',
      nationality: 'Spain',
      tacticalPhilosophy: 'TIKI_TAKA',
      clubId: selectedClubId!,
    });

    assert.notStrictEqual(secondCareer.saveId, createdSaveId, 'Each career must have a distinct saveId');

    // Reload first career and verify it has not been modified
    const firstCareer = await CareerService.loadCareerWorld(createdSaveId!);
    assert.strictEqual(firstCareer.metadata.managerName, 'Arsène Wenger');

    // Reload second career
    const secondReloaded = await CareerService.loadCareerWorld(secondCareer.saveId);
    assert.strictEqual(secondReloaded.metadata.managerName, 'Pep Guardiola');
  });

  await t.test('8. DashboardService: returns real dashboard data without fabricated records', async () => {
    const dashboard = await DashboardService.getDashboardData(createdSaveId!);

    assert.strictEqual(dashboard.manager.name, 'Arsène Wenger');
    assert.strictEqual(dashboard.club?.id, selectedClubId);
    assert.ok(dashboard.calendar.currentDate, 'Must have in-game date');
    assert.ok(dashboard.calendar.currentSeason, 'Must have in-game season');
    assert.ok(dashboard.standings.length > 0, 'Standings must be loaded from competition');
    assert.ok(dashboard.squadCondition.totalPlayers > 0, 'Squad condition players must be loaded');
    assert.ok(dashboard.finances.transferBudgetEur > 0, 'Transfer budget must be loaded');

    // Check human club is highlighted in standings
    const userStanding = dashboard.standings.find((s) => s.isUserClub);
    assert.ok(userStanding, 'User club must be flagged in standings');
    assert.strictEqual(userStanding.clubId, selectedClubId);
  });

  await t.test('9. AdvanceDay: advances simulation calendar by exactly one day and persists update', async () => {
    const beforeState = await CareerService.loadCareerWorld(createdSaveId!);
    const beforeDate = new Date(beforeState.world.currentDate);

    const advanceResult = await CareerService.advanceCareerDay(createdSaveId!, undefined, {
      mode: 'DAY',
      humanMatchPolicy: 'SIMULATE_ALL',
    });
    assert.strictEqual(advanceResult.success, true);

    const afterDate = new Date(advanceResult.currentDate);
    const timeDiffMs = afterDate.getTime() - beforeDate.getTime();
    assert.strictEqual(timeDiffMs, 24 * 60 * 60 * 1000, 'Must advance by exactly 24 hours');

    // Reload from SQLite to verify persistence
    const reloaded = await CareerService.loadCareerWorld(createdSaveId!);
    assert.strictEqual(
      reloaded.world.currentDate.toISOString(),
      afterDate.toISOString(),
      'Persisted date must match advanced date'
    );
  });

  await t.test('10. Concurrency: serialized mutex prevents race conditions on advanceDay', async () => {
    // Fire two advance day calls concurrently for the same save
    const [res1, res2] = await Promise.all([
      CareerService.advanceCareerDay(createdSaveId!, undefined, { mode: 'DAY', humanMatchPolicy: 'SIMULATE_ALL' }),
      CareerService.advanceCareerDay(createdSaveId!, undefined, { mode: 'DAY', humanMatchPolicy: 'SIMULATE_ALL' }),
    ]);

    assert.strictEqual(res1.success, true);
    assert.strictEqual(res2.success, true);

    const date1 = new Date(res1.currentDate);
    const date2 = new Date(res2.currentDate);

    // One must precede the other by 24h
    assert.notStrictEqual(date1.getTime(), date2.getTime(), 'Concurrent advanceDay must be serialized');
  });
});
