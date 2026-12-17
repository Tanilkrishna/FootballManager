import test from 'node:test';
import assert from 'node:assert';
import {
  CompetitionConfigRegistry,
  EuropeanQualificationResolver,
  FixtureScheduler,
  RoundRobinGenerator,
  SeasonCalendar,
  LeagueTable,
} from '../dist/index.js';
import type { Fixture, SimClub, LeagueStandingRecord } from '../dist/index.js';

function createMockStandings(count: number, prefix: string = 'club'): LeagueStandingRecord[] {
  const standings: LeagueStandingRecord[] = [];
  for (let i = 1; i <= count; i++) {
    standings.push({
      clubId: `${prefix}_${i}`,
      position: i,
      points: (count - i + 1) * 3,
      goalDifference: (count - i + 1) * 2,
      goalsFor: (count - i + 1) * 3,
    });
  }
  return standings;
}

test('Phase 5.5.1.1 Suite 1: Dynamic European Qualification Resolution & Cup Winner Cascades', () => {
  // Scenario 1: England base allocation, cup winner outside top 5 (Manchester United style, 8th place)
  const standingsEngland = createMockStandings(20, 'eng');
  const resolution1 = EuropeanQualificationResolver.resolve({
    competitionId: 'GB1',
    season: '2024/2025',
    standings: standingsEngland,
    primaryDomesticCupWinnerClubId: 'eng_8', // FA Cup winner is 8th
    secondaryDomesticCupWinnerClubId: 'eng_7', // EFL Cup winner is 7th
  });

  // Top 4 to Champions League
  assert.strictEqual(resolution1.championsLeague.length, 4);
  assert.deepStrictEqual(
    resolution1.championsLeague.map(c => c.clubId),
    ['eng_1', 'eng_2', 'eng_3', 'eng_4']
  );

  // 5th + FA Cup winner to Europa League
  assert.strictEqual(resolution1.europaLeague.length, 2);
  assert.strictEqual(resolution1.europaLeague[0].clubId, 'eng_8');
  assert.strictEqual(resolution1.europaLeague[0].qualificationMethod, 'DOMESTIC_CUP_WINNER');
  assert.strictEqual(resolution1.europaLeague[1].clubId, 'eng_5');
  assert.strictEqual(resolution1.europaLeague[1].qualificationMethod, 'LEAGUE_POSITION');

  // EFL Cup winner (7th) to Conference League
  assert.strictEqual(resolution1.conferenceLeague.length, 1);
  assert.strictEqual(resolution1.conferenceLeague[0].clubId, 'eng_7');
  assert.strictEqual(resolution1.conferenceLeague[0].qualificationMethod, 'LEAGUE_CUP_WINNER');

  // Bottom 3 to Relegation
  assert.strictEqual(resolution1.relegation.length, 3);
  assert.deepStrictEqual(
    resolution1.relegation.map(r => r.clubId),
    ['eng_18', 'eng_19', 'eng_20']
  );

  // Scenario 2: England cup winner cascade (1st wins FA Cup, 2nd wins EFL Cup)
  const resolution2 = EuropeanQualificationResolver.resolve({
    competitionId: 'GB1',
    season: '2024/2025',
    standings: standingsEngland,
    primaryDomesticCupWinnerClubId: 'eng_1', // 1st wins FA Cup
    secondaryDomesticCupWinnerClubId: 'eng_2', // 2nd wins EFL Cup
  });

  // Top 4 CL
  assert.strictEqual(resolution2.championsLeague.length, 4);

  // 5th & 6th (cascade) to Europa League
  assert.strictEqual(resolution2.europaLeague.length, 2);
  assert.strictEqual(resolution2.europaLeague[0].clubId, 'eng_5');
  assert.strictEqual(resolution2.europaLeague[0].qualificationMethod, 'LEAGUE_POSITION');
  assert.strictEqual(resolution2.europaLeague[1].clubId, 'eng_6');
  assert.strictEqual(resolution2.europaLeague[1].qualificationMethod, 'CASCADE_LEAGUE_POSITION');

  // 7th (cascade) to Conference League
  assert.strictEqual(resolution2.conferenceLeague.length, 1);
  assert.strictEqual(resolution2.conferenceLeague[0].clubId, 'eng_7');
  assert.strictEqual(resolution2.conferenceLeague[0].qualificationMethod, 'CASCADE_LEAGUE_POSITION');

  // Scenario 3: UEFA European Performance Spot (Italy / Germany 2024/25 bonus 5th CL place)
  const standingsItaly = createMockStandings(20, 'ita');
  const resolution3 = EuropeanQualificationResolver.resolve({
    competitionId: 'IT1',
    season: '2024/2025',
    standings: standingsItaly,
    primaryDomesticCupWinnerClubId: 'ita_3', // Coppa Italia winner in Top 5 (Juventus)
    hasEuropeanPerformanceSpot: true, // Italy earned 5th UCL spot
  });

  // Top 5 to Champions League
  assert.strictEqual(resolution3.championsLeague.length, 5);
  assert.strictEqual(resolution3.championsLeague[4].clubId, 'ita_5');
  assert.strictEqual(resolution3.championsLeague[4].qualificationMethod, 'EUROPEAN_PERFORMANCE_SPOT');

  // 6th & 7th (cascade from Coppa Italia) to Europa League
  assert.strictEqual(resolution3.europaLeague.length, 2);
  assert.strictEqual(resolution3.europaLeague[0].clubId, 'ita_6');
  assert.strictEqual(resolution3.europaLeague[1].clubId, 'ita_7');

  // 8th (cascade) to Conference League
  assert.strictEqual(resolution3.conferenceLeague.length, 1);
  assert.strictEqual(resolution3.conferenceLeague[0].clubId, 'ita_8');

  // Scenario 4: Ligue 1 (FR1) 18 teams, 16th playoff, 17th & 18th direct relegation
  const standingsFrance = createMockStandings(18, 'fra');
  const resolution4 = EuropeanQualificationResolver.resolve({
    competitionId: 'FR1',
    season: '2024/2025',
    standings: standingsFrance,
    primaryDomesticCupWinnerClubId: 'fra_1', // PSG wins Coupe de France
  });

  // Top 3 CL League Phase, 4th CL 3rd Qualifying Round
  assert.strictEqual(resolution4.championsLeague.length, 4);
  assert.strictEqual(resolution4.championsLeague[0].entryStage, 'LEAGUE_PHASE');
  assert.strictEqual(resolution4.championsLeague[3].entryStage, 'THIRD_QUALIFYING_ROUND');

  // 5th & 6th to Europa League
  assert.strictEqual(resolution4.europaLeague.length, 2);
  assert.strictEqual(resolution4.europaLeague[0].clubId, 'fra_5');
  assert.strictEqual(resolution4.europaLeague[1].clubId, 'fra_6');

  // 7th to Conference League
  assert.strictEqual(resolution4.conferenceLeague.length, 1);
  assert.strictEqual(resolution4.conferenceLeague[0].clubId, 'fra_7');

  // 16th playoff, 17th & 18th direct relegation
  assert.strictEqual(resolution4.relegation.length, 3);
  assert.strictEqual(resolution4.relegation[0].position, 16);
  assert.strictEqual(resolution4.relegation[0].target, 'RELEGATION_PLAYOFF');
  assert.strictEqual(resolution4.relegation[1].position, 17);
  assert.strictEqual(resolution4.relegation[1].target, 'RELEGATION');
  assert.strictEqual(resolution4.relegation[2].position, 18);
  assert.strictEqual(resolution4.relegation[2].target, 'RELEGATION');
});

test('Phase 5.5.1.1 Suite 2: Traceable Regulatory Sources and Statutory Citations', () => {
  const compIds = ['GB1', 'ES1', 'IT1', 'L1', 'FR1', 'CL'];

  for (const id of compIds) {
    const config = CompetitionConfigRegistry.getConfig(id, '2024/2025');
    assert.ok(config, `Config for ${id} must exist`);
    assert.ok(config.regulatoryCitation, `Config for ${id} must have regulatoryCitation`);

    const cit = config.regulatoryCitation;
    assert.ok(cit.documentTitle.length >= 5, `${id} documentTitle must be non-empty`);
    assert.ok(cit.documentEdition.includes('2024'), `${id} edition must reference 2024`);
    assert.ok(cit.publishingAuthority.length >= 3, `${id} publishingAuthority must be present`);
    assert.ok(cit.sourceUrl?.startsWith('https://'), `${id} sourceUrl must be a secure https link`);
    assert.ok(cit.clauseReferences.competitionFormat, `${id} must cite competition format rule`);
    assert.ok(cit.clauseReferences.tieBreakers, `${id} must cite tie breakers rule`);
    assert.ok(cit.clauseReferences.europeanQualification, `${id} must cite European qualification rule`);
  }
});

test('Phase 5.5.1.1 Suite 3: Scheduling Constraints, Stadium Sharing & Recovery Windows', () => {
  const calendar = new SeasonCalendar();
  const clubs: string[] = [];
  for (let i = 1; i <= 20; i++) {
    clubs.push(`club_${i}`);
  }

  // Inter and AC Milan paired stadium constraint (shared venue)
  const pairedConstraints = [
    {
      clubA: 'club_1',
      clubB: 'club_2',
      reason: 'SHARED_STADIUM' as const,
    },
  ];

  const fixtures = RoundRobinGenerator.generateDoubleRoundRobin(
    'IT1',
    '2024/2025',
    clubs,
    calendar,
    {
      seed: 42,
      pairedClubConstraints: pairedConstraints,
    }
  );

  assert.strictEqual(fixtures.length, 380);

  // Check shared stadium: club_1 and club_2 must NEVER play a home match on the exact same date
  const club1HomeDates = new Set(
    fixtures.filter(f => f.homeClubId === 'club_1').map(f => new Date(f.scheduledDate).toISOString())
  );
  const club2HomeDates = new Set(
    fixtures.filter(f => f.homeClubId === 'club_2').map(f => new Date(f.scheduledDate).toISOString())
  );

  for (const d of club1HomeDates) {
    assert.strictEqual(club2HomeDates.has(d), false, `Stadium collision: club_1 and club_2 both home on ${d}`);
  }

  // Check that all generated fixtures have metadata flags
  for (const f of fixtures) {
    assert.strictEqual(f.isGeneratedDate, true);
    assert.strictEqual(f.provisionalSlot, true);
    assert.strictEqual(f.scheduleProvenance, 'PROCEDURALLY_GENERATED_SCHEDULE');
  }

  // Check no matches scheduled on international breaks
  const intlBreaks = calendar.getSeasonSchedule('2024/2025').internationalBreaks;
  for (const f of fixtures) {
    const fTime = new Date(f.scheduledDate).getTime();
    for (const ib of intlBreaks) {
      const inBreak = fTime >= ib.startDate.getTime() && fTime <= ib.endDate.getTime();
      assert.strictEqual(inBreak, false, `Fixture ${f.id} scheduled during international break ${ib.name}`);
    }
  }

  // Check minimum 48 hours recovery for each club between consecutive matches
  for (const cid of clubs) {
    const clubFixtures = fixtures
      .filter(f => f.homeClubId === cid || f.awayClubId === cid)
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());

    for (let i = 1; i < clubFixtures.length; i++) {
      const prev = new Date(clubFixtures[i - 1].scheduledDate).getTime();
      const curr = new Date(clubFixtures[i].scheduledDate).getTime();
      const diffHours = (curr - prev) / (1000 * 3600);
      assert.ok(
        diffHours >= 48,
        `Club ${cid} has insufficient recovery between ${clubFixtures[i - 1].id} and ${clubFixtures[i].id}: ${diffHours}h`
      );
    }
  }
});

test('Phase 5.5.1.1 Suite 4: Postponement Lifecycle, Server Authority Validation & Tamper Protection', () => {
  const testFixture: Fixture = {
    id: 'fix_chain_test_1',
    competitionId: 'GB1',
    season: '2024/2025',
    round: 12,
    homeClubId: 'arsenal',
    awayClubId: 'chelsea',
    scheduledDate: '2024-11-10T15:00:00Z',
    status: 'SCHEDULED',
    homeScore: 0,
    awayScore: 0,
    isVerified: false,
    scheduleProvenance: 'PROCEDURALLY_GENERATED_SCHEDULE',
  };

  // 1. Validation rejection on invalid reason (too short / empty)
  assert.throws(() => {
    FixtureScheduler.postponeFixture(testFixture, 'Bad');
  }, /ValidationFailed/);

  // 2. Validation rejection on invalid authority (empty / too short)
  assert.throws(() => {
    FixtureScheduler.postponeFixture(testFixture, 'Valid reason for weather', 'X');
  }, /ValidationFailed/);

  // 3. Step 1: Postpone fixture
  const t1 = '2024-11-09T18:00:00Z';
  const postponed1 = FixtureScheduler.postponeFixture(
    testFixture,
    'Adverse weather conditions (Storm Dennis)',
    'LEAGUE_OFFICIAL',
    t1
  );
  assert.strictEqual(postponed1.status, 'POSTPONED');
  assert.strictEqual(postponed1.originalScheduledDate, '2024-11-10T15:00:00Z');
  assert.strictEqual(postponed1.statusHistory?.length, 1);

  // 4. Step 2: Reschedule fixture
  const t2 = '2024-11-12T10:00:00Z';
  const rescheduled1 = FixtureScheduler.rescheduleFixtureToDate(
    postponed1,
    '2024-12-18T19:45:00Z',
    'Midweek slot allocated by League',
    'COMPETITION_SCHEDULING_COMMITTEE',
    t2
  );
  assert.strictEqual(rescheduled1.status, 'SCHEDULED');
  assert.strictEqual(rescheduled1.scheduledDate, '2024-12-18T19:45:00Z');
  assert.strictEqual(rescheduled1.rescheduledCount, 1);
  assert.strictEqual(rescheduled1.statusHistory?.length, 2);

  // 5. Step 3: Second postponement (e.g. FA Cup Replay clash)
  const t3 = '2024-12-15T12:00:00Z';
  const postponed2 = FixtureScheduler.postponeFixture(
    rescheduled1,
    'FA Cup Second Round replay scheduling clash',
    'POLICE_SAFETY_ADVISORY',
    t3
  );
  assert.strictEqual(postponed2.status, 'POSTPONED');
  assert.strictEqual(postponed2.originalScheduledDate, '2024-11-10T15:00:00Z'); // Still original!
  assert.strictEqual(postponed2.statusHistory?.length, 3);

  // 6. Step 4: Second rescheduling
  const t4 = '2024-12-16T14:00:00Z';
  const rescheduled2 = FixtureScheduler.rescheduleFixtureToDate(
    postponed2,
    '2025-01-22T20:00:00Z',
    'January midweek slot allocated',
    'COMPETITION_SCHEDULING_COMMITTEE',
    t4
  );
  assert.strictEqual(rescheduled2.status, 'SCHEDULED');
  assert.strictEqual(rescheduled2.scheduledDate, '2025-01-22T20:00:00Z');
  assert.strictEqual(rescheduled2.originalScheduledDate, '2024-11-10T15:00:00Z');
  assert.strictEqual(rescheduled2.rescheduledCount, 2);
  assert.strictEqual(rescheduled2.statusHistory?.length, 4);

  // 7. Verify audit chain integrity
  const integrity = FixtureScheduler.verifyHistoryIntegrity(rescheduled2);
  assert.strictEqual(integrity.valid, true, `Integrity errors: ${integrity.errors.join('; ')}`);

  // 8. Tamper detection: modify history entry -> integrity check fails
  const tamperedFixture: Fixture = {
    ...rescheduled2,
    statusHistory: rescheduled2.statusHistory?.map((h, idx) =>
      idx === 1 ? { ...h, newStatus: 'CANCELLED' as any } : { ...h }
    ),
  };
  const tamperedIntegrity = FixtureScheduler.verifyHistoryIntegrity(tamperedFixture);
  assert.strictEqual(tamperedIntegrity.valid, false, 'Tampered transition must fail integrity check');
  assert.ok(tamperedIntegrity.errors.length > 0);
});

test('Phase 5.5.1.1 Suite 5: Full-Season Simulation with Postponements & State Persistence', () => {
  const calendar = new SeasonCalendar();
  const clubs: SimClub[] = [];
  for (let i = 1; i <= 20; i++) {
    clubs.push({
      id: `pl_c_${i}`,
      name: `Premier Club ${i}`,
      shortName: `PC${i}`,
      competitionId: 'GB1',
      stadiumName: `Stadium ${i}`,
      stadiumCapacity: 40000,
      reputation: 75,
      balanceEur: 50_000_000,
      wageBudgetWeeklyEur: 1_000_000,
    });
  }

  const clubIds = clubs.map(c => c.id);
  const fullSeason = RoundRobinGenerator.generateDoubleRoundRobin('GB1', '2024/2025', clubIds, calendar, { seed: 777 });
  assert.strictEqual(fullSeason.length, 380);

  // Intentionally postpone 5 matches from rounds 5, 10, 15, 20, 25
  const postponedIndices = [40, 95, 145, 195, 245];
  for (const idx of postponedIndices) {
    const f = fullSeason[idx];
    FixtureScheduler.postponeFixture(f, `Matchday ${f.round} postponement due to weather`, 'LEAGUE_OFFICIAL');
    // Reschedule to a date near end of season (e.g. April 2025)
    FixtureScheduler.rescheduleFixtureToDate(
      f,
      `2025-04-${10 + (idx % 15)}T19:45:00Z`,
      'Spring midweek rescheduling',
      'COMPETITION_SCHEDULING_COMMITTEE'
    );
  }

  // Verify all 5 have rescheduledCount = 1 and statusHistory.length = 2
  for (const idx of postponedIndices) {
    const f = fullSeason[idx];
    assert.strictEqual(f.rescheduledCount, 1);
    assert.strictEqual(f.statusHistory?.length, 2);
    assert.strictEqual(f.status, 'SCHEDULED');
  }

  // Serialize to JSON (simulating database save / load)
  const serialized = JSON.stringify(fullSeason);
  const reloadedSeason: Fixture[] = JSON.parse(serialized);

  assert.strictEqual(reloadedSeason.length, 380);
  for (let i = 0; i < 380; i++) {
    const orig = fullSeason[i];
    const loaded = reloadedSeason[i];
    assert.strictEqual(loaded.id, orig.id);
    assert.strictEqual(
      new Date(loaded.scheduledDate).toISOString(),
      new Date(orig.scheduledDate).toISOString()
    );
    assert.strictEqual(
      loaded.originalScheduledDate ? new Date(loaded.originalScheduledDate).toISOString() : undefined,
      orig.originalScheduledDate ? new Date(orig.originalScheduledDate).toISOString() : undefined
    );
    assert.strictEqual(loaded.rescheduledCount, orig.rescheduledCount);
    assert.strictEqual(loaded.status, orig.status);
    if (orig.statusHistory) {
      assert.strictEqual(loaded.statusHistory?.length, orig.statusHistory.length);
      for (let h = 0; h < orig.statusHistory.length; h++) {
        assert.strictEqual(loaded.statusHistory[h].previousStatus, orig.statusHistory[h].previousStatus);
        assert.strictEqual(loaded.statusHistory[h].newStatus, orig.statusHistory[h].newStatus);
        assert.strictEqual(loaded.statusHistory[h].reason, orig.statusHistory[h].reason);
        assert.strictEqual(loaded.statusHistory[h].authority, orig.statusHistory[h].authority);
      }
    }
  }

  // Simulate all 380 fixtures deterministically
  for (const f of reloadedSeason) {
    f.homeScore = Math.floor(Math.random() * 4);
    f.awayScore = Math.floor(Math.random() * 3);
    f.status = 'COMPLETED';
    f.played = true as any;
  }

  // Calculate table
  const table = new LeagueTable('GB1', clubs);
  table.processFixtures(reloadedSeason);
  const standings = table.getStandings();

  assert.strictEqual(standings.length, 20);
  let totalPoints = 0;
  let totalPlayed = 0;
  for (const row of standings) {
    assert.strictEqual(row.played, 38, `Each team must play exactly 38 matches, got ${row.played}`);
    assert.strictEqual(row.won + row.drawn + row.lost, 38);
    assert.strictEqual(row.points, row.won * 3 + row.drawn);
    assert.strictEqual(row.goalDifference, row.goalsFor - row.goalsAgainst);
    totalPlayed += row.played;
    totalPoints += row.points;
  }
  assert.strictEqual(totalPlayed, 760); // 380 * 2
  assert.ok(totalPoints > 0);
});
