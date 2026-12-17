process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EuropeanQualificationResolver,
  OFFICIAL_2023_2024_UEFA_COEFFICIENTS,
  FixtureScheduler,
  GENESIS_HASH,
  AUTHORIZED_SCHEDULING_ROLES,
  SeasonCalendar,
  RoundRobinGenerator,
} from '@fbm/engine';
import type {
  LeagueStandingRecord,
  AssociationCoefficientRecord,
  Fixture,
  PairedClubConstraint,
} from '@fbm/engine';
import { CareerService } from '../src/server/services/career.service.ts';
import { ClubService } from '../src/server/services/club.service.ts';

test('Phase 5.5.1.2 Final Sign-Off: European Real-World Accuracy, Cryptographic Audit Chain & SQLite Persistence', async (t) => {

  // ============================================================================
  // SUITE 1: REAL-WORLD 2023/24 EUROPEAN QUALIFICATION ACROSS ALL 5 LEAGUES
  // ============================================================================
  await t.test('1. European Qualification: Real-World 2023/24 Standings & Cup Winner Cascades across 5 Leagues', async (st) => {

    await st.test('1.1 England (Premier League GB1): FA Cup cascade to Man Utd (8th), EFL Cup cascade to Chelsea (6th), Newcastle (7th) excluded', () => {
      const plStandings: LeagueStandingRecord[] = [
        { clubId: 'c_man_city', position: 1, points: 91, goalDifference: 62, goalsFor: 96 },
        { clubId: 'c_arsenal', position: 2, points: 89, goalDifference: 62, goalsFor: 91 },
        { clubId: 'c_liverpool', position: 3, points: 82, goalDifference: 45, goalsFor: 86 },
        { clubId: 'c_aston_villa', position: 4, points: 68, goalDifference: 15, goalsFor: 76 },
        { clubId: 'c_tottenham', position: 5, points: 66, goalDifference: 13, goalsFor: 74 },
        { clubId: 'c_chelsea', position: 6, points: 63, goalDifference: 14, goalsFor: 77 },
        { clubId: 'c_newcastle', position: 7, points: 60, goalDifference: 23, goalsFor: 85 },
        { clubId: 'c_man_utd', position: 8, points: 60, goalDifference: -1, goalsFor: 57 },
        { clubId: 'c_west_ham', position: 9, points: 52, goalDifference: -14, goalsFor: 60 },
        { clubId: 'c_crystal_palace', position: 10, points: 49, goalDifference: -1, goalsFor: 57 },
        { clubId: 'c_brighton', position: 11, points: 48, goalDifference: -7, goalsFor: 55 },
        { clubId: 'c_bournemouth', position: 12, points: 48, goalDifference: -13, goalsFor: 54 },
        { clubId: 'c_fulham', position: 13, points: 47, goalDifference: -6, goalsFor: 55 },
        { clubId: 'c_wolves', position: 14, points: 46, goalDifference: -15, goalsFor: 50 },
        { clubId: 'c_everton', position: 15, points: 40, goalDifference: -11, goalsFor: 40 },
        { clubId: 'c_brentford', position: 16, points: 39, goalDifference: -9, goalsFor: 56 },
        { clubId: 'c_nottm_forest', position: 17, points: 32, goalDifference: -18, goalsFor: 49 },
        { clubId: 'c_luton', position: 18, points: 26, goalDifference: -33, goalsFor: 52 },
        { clubId: 'c_burnley', position: 19, points: 24, goalDifference: -37, goalsFor: 41 },
        { clubId: 'c_sheff_utd', position: 20, points: 16, goalDifference: -69, goalsFor: 35 },
      ];

      const resolution = EuropeanQualificationResolver.resolve({
        competitionId: 'GB1',
        season: '2023/2024',
        standings: plStandings,
        primaryDomesticCupWinnerClubId: 'c_man_utd', // FA Cup Winner (finished 8th)
        secondaryDomesticCupWinnerClubId: 'c_liverpool', // EFL Cup Winner (finished 3rd, CL)
        hasEuropeanPerformanceSpot: false, // England 3rd in UEFA coefficients (17.375), no EPS
      });

      // Champions League: Top 4
      assert.equal(resolution.championsLeague.length, 4);
      assert.deepEqual(
        resolution.championsLeague.map(c => c.clubId),
        ['c_man_city', 'c_arsenal', 'c_liverpool', 'c_aston_villa']
      );

      // Europa League: FA Cup winner (Man Utd) + 5th place (Tottenham)
      assert.equal(resolution.europaLeague.length, 2);
      assert.equal(resolution.europaLeague[0].clubId, 'c_man_utd');
      assert.equal(resolution.europaLeague[0].qualificationMethod, 'DOMESTIC_CUP_WINNER');
      assert.equal(resolution.europaLeague[1].clubId, 'c_tottenham');
      assert.equal(resolution.europaLeague[1].qualificationMethod, 'LEAGUE_POSITION');

      // Conference League: EFL Cup winner (Liverpool) already in CL, cascades to 6th Chelsea
      assert.equal(resolution.conferenceLeague.length, 1);
      assert.equal(resolution.conferenceLeague[0].clubId, 'c_chelsea');
      assert.equal(resolution.conferenceLeague[0].qualificationMethod, 'CASCADE_LEAGUE_POSITION');

      // 7th Newcastle must NOT be qualified for any European competition
      const allEuropeanClubs = [
        ...resolution.championsLeague.map(c => c.clubId),
        ...resolution.europaLeague.map(c => c.clubId),
        ...resolution.conferenceLeague.map(c => c.clubId),
      ];
      assert.equal(allEuropeanClubs.includes('c_newcastle'), false, 'Newcastle (7th) must not qualify for Europe');

      // Relegation: Luton, Burnley, Sheffield Utd
      assert.equal(resolution.relegation.length, 3);
      assert.deepEqual(
        resolution.relegation.map(r => r.clubId),
        ['c_luton', 'c_burnley', 'c_sheff_utd']
      );
    });

    await st.test('1.2 Spain (La Liga ES1): Copa del Rey winner Athletic Club (5th) cascades extra UEL spot to Real Sociedad (6th), Real Betis (7th) to UECL', () => {
      const laLigaStandings: LeagueStandingRecord[] = [
        { clubId: 'c_real_madrid', position: 1, points: 95, goalDifference: 61, goalsFor: 87 },
        { clubId: 'c_barcelona', position: 2, points: 85, goalDifference: 35, goalsFor: 79 },
        { clubId: 'c_girona', position: 3, points: 81, goalDifference: 39, goalsFor: 85 },
        { clubId: 'c_atletico_madrid', position: 4, points: 76, goalDifference: 27, goalsFor: 70 },
        { clubId: 'c_athletic_club', position: 5, points: 68, goalDifference: 24, goalsFor: 61 },
        { clubId: 'c_real_sociedad', position: 6, points: 60, goalDifference: 12, goalsFor: 51 },
        { clubId: 'c_real_betis', position: 7, points: 57, goalDifference: 3, goalsFor: 48 },
        { clubId: 'c_villarreal', position: 8, points: 53, goalDifference: 0, goalsFor: 65 },
        { clubId: 'c_valencia', position: 9, points: 49, goalDifference: -5, goalsFor: 40 },
        { clubId: 'c_alaves', position: 10, points: 46, goalDifference: -10, goalsFor: 36 },
        { clubId: 'c_osasuna', position: 11, points: 45, goalDifference: -11, goalsFor: 45 },
        { clubId: 'c_getafe', position: 12, points: 43, goalDifference: -12, goalsFor: 42 },
        { clubId: 'c_celta_vigo', position: 13, points: 41, goalDifference: -11, goalsFor: 46 },
        { clubId: 'c_sevilla', position: 14, points: 41, goalDifference: -6, goalsFor: 48 },
        { clubId: 'c_mallorca', position: 15, points: 40, goalDifference: -11, goalsFor: 33 },
        { clubId: 'c_las_palmas', position: 16, points: 40, goalDifference: -14, goalsFor: 33 },
        { clubId: 'c_rayo_vallecano', position: 17, points: 38, goalDifference: -19, goalsFor: 29 },
        { clubId: 'c_cadiz', position: 18, points: 33, goalDifference: -29, goalsFor: 26 },
        { clubId: 'c_almeria', position: 19, points: 21, goalDifference: -32, goalsFor: 43 },
        { clubId: 'c_granada', position: 20, points: 21, goalDifference: -43, goalsFor: 36 },
      ];

      const resolution = EuropeanQualificationResolver.resolve({
        competitionId: 'ES1',
        season: '2023/2024',
        standings: laLigaStandings,
        primaryDomesticCupWinnerClubId: 'c_athletic_club', // Copa del Rey winner (finished 5th)
        hasEuropeanPerformanceSpot: false,
      });

      // Champions League: Top 4
      assert.equal(resolution.championsLeague.length, 4);
      assert.deepEqual(
        resolution.championsLeague.map(c => c.clubId),
        ['c_real_madrid', 'c_barcelona', 'c_girona', 'c_atletico_madrid']
      );

      // Europa League: Athletic Club (Copa del Rey) + Real Sociedad (6th cascade)
      assert.equal(resolution.europaLeague.length, 2);
      assert.equal(resolution.europaLeague[0].clubId, 'c_athletic_club');
      assert.equal(resolution.europaLeague[0].qualificationMethod, 'DOMESTIC_CUP_WINNER');
      assert.equal(resolution.europaLeague[1].clubId, 'c_real_sociedad');

      // Conference League: Real Betis (7th cascade)
      assert.equal(resolution.conferenceLeague.length, 1);
      assert.equal(resolution.conferenceLeague[0].clubId, 'c_real_betis');

      // Relegation: Cadiz, Almeria, Granada
      assert.deepEqual(
        resolution.relegation.map(r => r.clubId),
        ['c_cadiz', 'c_almeria', 'c_granada']
      );
    });

    await st.test('1.3 Italy (Serie A IT1): Italy earns European Performance Spot -> Top 5 to UCL (Bologna 5th), Coppa Italia cascades, Fiorentina (8th) to UECL', () => {
      const serieAStandings: LeagueStandingRecord[] = [
        { clubId: 'c_inter', position: 1, points: 94, goalDifference: 67, goalsFor: 89 },
        { clubId: 'c_milan', position: 2, points: 75, goalDifference: 27, goalsFor: 76 },
        { clubId: 'c_juventus', position: 3, points: 71, goalDifference: 23, goalsFor: 54 },
        { clubId: 'c_atalanta', position: 4, points: 69, goalDifference: 30, goalsFor: 72 },
        { clubId: 'c_bologna', position: 5, points: 68, goalDifference: 22, goalsFor: 54 },
        { clubId: 'c_roma', position: 6, points: 63, goalDifference: 19, goalsFor: 65 },
        { clubId: 'c_lazio', position: 7, points: 61, goalDifference: 10, goalsFor: 49 },
        { clubId: 'c_fiorentina', position: 8, points: 60, goalDifference: 17, goalsFor: 61 },
        { clubId: 'c_torino', position: 9, points: 53, goalDifference: 0, goalsFor: 36 },
        { clubId: 'c_napoli', position: 10, points: 53, goalDifference: 7, goalsFor: 55 },
        { clubId: 'c_genoa', position: 11, points: 49, goalDifference: 0, goalsFor: 45 },
        { clubId: 'c_monza', position: 12, points: 45, goalDifference: -12, goalsFor: 39 },
        { clubId: 'c_verona', position: 13, points: 38, goalDifference: -13, goalsFor: 38 },
        { clubId: 'c_lecce', position: 14, points: 38, goalDifference: -22, goalsFor: 32 },
        { clubId: 'c_udinese', position: 15, points: 37, goalDifference: -16, goalsFor: 37 },
        { clubId: 'c_cagliari', position: 16, points: 36, goalDifference: -26, goalsFor: 42 },
        { clubId: 'c_empoli', position: 17, points: 36, goalDifference: -25, goalsFor: 29 },
        { clubId: 'c_frosinone', position: 18, points: 35, goalDifference: -25, goalsFor: 44 },
        { clubId: 'c_sassuolo', position: 19, points: 30, goalDifference: -32, goalsFor: 43 },
        { clubId: 'c_salernitana', position: 20, points: 17, goalDifference: -49, goalsFor: 32 },
      ];

      const resolution = EuropeanQualificationResolver.resolve({
        competitionId: 'IT1',
        season: '2023/2024',
        standings: serieAStandings,
        primaryDomesticCupWinnerClubId: 'c_juventus', // Coppa Italia winner (finished 3rd, CL)
        hasEuropeanPerformanceSpot: true, // Italy 1st in UEFA coefficients (21.000)
      });

      // Champions League: 5 spots due to EPS
      assert.equal(resolution.championsLeague.length, 5);
      assert.deepEqual(
        resolution.championsLeague.map(c => c.clubId),
        ['c_inter', 'c_milan', 'c_juventus', 'c_atalanta', 'c_bologna']
      );
      assert.equal(resolution.championsLeague[4].clubId, 'c_bologna');
      assert.equal(resolution.championsLeague[4].qualificationMethod, 'EUROPEAN_PERFORMANCE_SPOT');

      // Europa League: 6th Roma and 7th Lazio (via Coppa Italia cascade)
      assert.equal(resolution.europaLeague.length, 2);
      assert.equal(resolution.europaLeague[0].clubId, 'c_roma');
      assert.equal(resolution.europaLeague[1].clubId, 'c_lazio');

      // Conference League: 8th Fiorentina
      assert.equal(resolution.conferenceLeague.length, 1);
      assert.equal(resolution.conferenceLeague[0].clubId, 'c_fiorentina');

      // Relegation: Bottom 3 direct
      assert.deepEqual(
        resolution.relegation.map(r => r.clubId),
        ['c_frosinone', 'c_sassuolo', 'c_salernitana']
      );
    });

    await st.test('1.4 Germany (Bundesliga L1): Germany earns European Performance Spot -> Top 5 to UCL (Dortmund 5th), Heidenheim (8th) to UECL, 16th Bochum to Playoff', () => {
      const bundesligaStandings: LeagueStandingRecord[] = [
        { clubId: 'c_bayer_leverkusen', position: 1, points: 90, goalDifference: 65, goalsFor: 89 },
        { clubId: 'c_stuttgart', position: 2, points: 73, goalDifference: 34, goalsFor: 78 },
        { clubId: 'c_bayern_munich', position: 3, points: 72, goalDifference: 49, goalsFor: 94 },
        { clubId: 'c_rb_leipzig', position: 4, points: 65, goalDifference: 38, goalsFor: 77 },
        { clubId: 'c_borussia_dortmund', position: 5, points: 63, goalDifference: 25, goalsFor: 68 },
        { clubId: 'c_eintracht_frankfurt', position: 6, points: 47, goalDifference: 1, goalsFor: 51 },
        { clubId: 'c_hoffenheim', position: 7, points: 46, goalDifference: 0, goalsFor: 66 },
        { clubId: 'c_heidenheim', position: 8, points: 42, goalDifference: -5, goalsFor: 50 },
        { clubId: 'c_werder_bremen', position: 9, points: 42, goalDifference: -6, goalsFor: 48 },
        { clubId: 'c_freiburg', position: 10, points: 42, goalDifference: -13, goalsFor: 45 },
        { clubId: 'c_augsburg', position: 11, points: 39, goalDifference: -10, goalsFor: 50 },
        { clubId: 'c_wolfsburg', position: 12, points: 37, goalDifference: -15, goalsFor: 41 },
        { clubId: 'c_mainz', position: 13, points: 35, goalDifference: -12, goalsFor: 39 },
        { clubId: 'c_borussia_mgladbach', position: 14, points: 34, goalDifference: -11, goalsFor: 56 },
        { clubId: 'c_union_berlin', position: 15, points: 33, goalDifference: -25, goalsFor: 33 },
        { clubId: 'c_bochum', position: 16, points: 33, goalDifference: -32, goalsFor: 42 },
        { clubId: 'c_koln', position: 17, points: 27, goalDifference: -32, goalsFor: 28 },
        { clubId: 'c_darmstadt', position: 18, points: 17, goalDifference: -56, goalsFor: 30 },
      ];

      const resolution = EuropeanQualificationResolver.resolve({
        competitionId: 'L1',
        season: '2023/2024',
        standings: bundesligaStandings,
        primaryDomesticCupWinnerClubId: 'c_bayer_leverkusen', // DFB-Pokal winner (finished 1st, CL)
        hasEuropeanPerformanceSpot: true, // Germany 2nd in UEFA coefficients (19.357)
      });

      // Champions League: 5 spots due to EPS
      assert.equal(resolution.championsLeague.length, 5);
      assert.deepEqual(
        resolution.championsLeague.map(c => c.clubId),
        ['c_bayer_leverkusen', 'c_stuttgart', 'c_bayern_munich', 'c_rb_leipzig', 'c_borussia_dortmund']
      );
      assert.equal(resolution.championsLeague[4].clubId, 'c_borussia_dortmund');
      assert.equal(resolution.championsLeague[4].qualificationMethod, 'EUROPEAN_PERFORMANCE_SPOT');

      // Europa League: Frankfurt (6th) + Hoffenheim (7th)
      assert.equal(resolution.europaLeague.length, 2);
      assert.equal(resolution.europaLeague[0].clubId, 'c_eintracht_frankfurt');
      assert.equal(resolution.europaLeague[1].clubId, 'c_hoffenheim');

      // Conference League: Heidenheim (8th)
      assert.equal(resolution.conferenceLeague.length, 1);
      assert.equal(resolution.conferenceLeague[0].clubId, 'c_heidenheim');

      // Relegation: 16th Bochum to Playoff, 17th Köln and 18th Darmstadt direct
      assert.equal(resolution.relegation.length, 3);
      assert.equal(resolution.relegation[0].clubId, 'c_bochum');
      assert.equal(resolution.relegation[0].target, 'RELEGATION_PLAYOFF');
      assert.equal(resolution.relegation[1].clubId, 'c_koln');
      assert.equal(resolution.relegation[1].target, 'RELEGATION');
      assert.equal(resolution.relegation[2].clubId, 'c_darmstadt');
      assert.equal(resolution.relegation[2].target, 'RELEGATION');
    });

    await st.test('1.5 France (Ligue 1 FR1): Top 3 to UCL League Phase, 4th Lille to UCL Q3, Coupe de France cascade to 5th Nice & 6th Lyon, Lens (7th) to UECL', () => {
      const ligue1Standings: LeagueStandingRecord[] = [
        { clubId: 'c_psg', position: 1, points: 76, goalDifference: 48, goalsFor: 81 },
        { clubId: 'c_monaco', position: 2, points: 67, goalDifference: 26, goalsFor: 68 },
        { clubId: 'c_brest', position: 3, points: 61, goalDifference: 18, goalsFor: 52 },
        { clubId: 'c_lille', position: 4, points: 59, goalDifference: 18, goalsFor: 52 },
        { clubId: 'c_nice', position: 5, points: 55, goalDifference: 11, goalsFor: 40 },
        { clubId: 'c_lyon', position: 6, points: 53, goalDifference: -6, goalsFor: 49 },
        { clubId: 'c_lens', position: 7, points: 51, goalDifference: 8, goalsFor: 45 },
        { clubId: 'c_marseille', position: 8, points: 50, goalDifference: 11, goalsFor: 52 },
        { clubId: 'c_reims', position: 9, points: 47, goalDifference: -5, goalsFor: 42 },
        { clubId: 'c_rennes', position: 10, points: 46, goalDifference: 7, goalsFor: 53 },
        { clubId: 'c_toulouse', position: 11, points: 43, goalDifference: -4, goalsFor: 42 },
        { clubId: 'c_montpellier', position: 12, points: 41, goalDifference: -5, goalsFor: 43 },
        { clubId: 'c_strasbourg', position: 13, points: 39, goalDifference: -12, goalsFor: 38 },
        { clubId: 'c_nantes', position: 14, points: 33, goalDifference: -25, goalsFor: 30 },
        { clubId: 'c_le_havre', position: 15, points: 32, goalDifference: -11, goalsFor: 34 },
        { clubId: 'c_metz', position: 16, points: 29, goalDifference: -23, goalsFor: 35 },
        { clubId: 'c_lorient', position: 17, points: 29, goalDifference: -23, goalsFor: 43 },
        { clubId: 'c_clermont', position: 18, points: 25, goalDifference: -34, goalsFor: 26 },
      ];

      const resolution = EuropeanQualificationResolver.resolve({
        competitionId: 'FR1',
        season: '2023/2024',
        standings: ligue1Standings,
        primaryDomesticCupWinnerClubId: 'c_psg', // Coupe de France winner (1st, CL)
      });

      // Champions League: 3 direct + 1 qualifying
      assert.equal(resolution.championsLeague.length, 4);
      assert.equal(resolution.championsLeague[0].entryStage, 'LEAGUE_PHASE');
      assert.equal(resolution.championsLeague[1].entryStage, 'LEAGUE_PHASE');
      assert.equal(resolution.championsLeague[2].entryStage, 'LEAGUE_PHASE');
      assert.equal(resolution.championsLeague[3].clubId, 'c_lille');
      assert.equal(resolution.championsLeague[3].entryStage, 'THIRD_QUALIFYING_ROUND');

      // Europa League: Nice (5th) + Lyon (6th via cup cascade)
      assert.equal(resolution.europaLeague.length, 2);
      assert.equal(resolution.europaLeague[0].clubId, 'c_nice');
      assert.equal(resolution.europaLeague[1].clubId, 'c_lyon');

      // Conference League: Lens (7th)
      assert.equal(resolution.conferenceLeague.length, 1);
      assert.equal(resolution.conferenceLeague[0].clubId, 'c_lens');

      // Relegation: 16th Metz to Playoff, 17th Lorient and 18th Clermont direct
      assert.equal(resolution.relegation.length, 3);
      assert.equal(resolution.relegation[0].clubId, 'c_metz');
      assert.equal(resolution.relegation[0].target, 'RELEGATION_PLAYOFF');
      assert.equal(resolution.relegation[1].clubId, 'c_lorient');
      assert.equal(resolution.relegation[1].target, 'RELEGATION');
      assert.equal(resolution.relegation[2].clubId, 'c_clermont');
      assert.equal(resolution.relegation[2].target, 'RELEGATION');
    });
  });

  // ============================================================================
  // SUITE 2: UEFA DYNAMIC ASSOCIATION COEFFICIENT RANKINGS & EPS RESOLUTION
  // ============================================================================
  await t.test('2. Dynamic EPS: UEFA 1-Year Association Coefficient Ranking & Automatic Allocation', () => {
    // 2.1 Verify official 2023/24 UEFA rankings
    const top2 = EuropeanQualificationResolver.resolveEuropeanPerformanceSpots(OFFICIAL_2023_2024_UEFA_COEFFICIENTS);
    assert.deepEqual(top2, ['IT', 'DE'], 'Top 2 associations for 2024/25 EPS must be Italy (21.000) and Germany (19.357)');

    // 2.2 Dynamic derivation through DynamicQualificationContext
    const mockStandings: LeagueStandingRecord[] = Array.from({ length: 20 }, (_, i) => ({
      clubId: `club_${i + 1}`,
      position: i + 1,
      points: 100 - i * 3,
      goalDifference: 50 - i * 2,
      goalsFor: 70 - i,
    }));

    // For Italy (IT1): should dynamically earn EPS
    const itResolution = EuropeanQualificationResolver.resolve({
      competitionId: 'IT1',
      season: '2024/2025',
      standings: mockStandings,
      coefficientRankings: OFFICIAL_2023_2024_UEFA_COEFFICIENTS,
    });
    assert.equal(itResolution.championsLeague.length, 5, 'Italy dynamically earns 5th CL slot via coefficient rankings');
    assert.equal(itResolution.championsLeague[4].qualificationMethod, 'EUROPEAN_PERFORMANCE_SPOT');

    // For England (GB1): should NOT earn EPS with 2023/24 rankings (rank 3, 17.375)
    const engResolution = EuropeanQualificationResolver.resolve({
      competitionId: 'GB1',
      season: '2024/2025',
      standings: mockStandings,
      coefficientRankings: OFFICIAL_2023_2024_UEFA_COEFFICIENTS,
    });
    assert.equal(engResolution.championsLeague.length, 4, 'England stays at 4 CL slots because it ranked 3rd in UEFA coefficients');

    // 2.3 Dynamic Simulation Scenario: England (Rank 1) and Spain (Rank 2) earn EPS in next cycle
    const futureCoefficients: AssociationCoefficientRecord[] = [
      { associationCode: 'GB', countryName: 'England', season: '2024/25', points: 22.500, rank: 1 },
      { associationCode: 'ES', countryName: 'Spain', season: '2024/25', points: 21.125, rank: 2 },
      { associationCode: 'IT', countryName: 'Italy', season: '2024/25', points: 18.000, rank: 3 },
      { associationCode: 'DE', countryName: 'Germany', season: '2024/25', points: 17.500, rank: 4 },
      { associationCode: 'FR', countryName: 'France', season: '2024/25', points: 16.000, rank: 5 },
    ];

    const dynamicTop2 = EuropeanQualificationResolver.resolveEuropeanPerformanceSpots(futureCoefficients);
    assert.deepEqual(dynamicTop2, ['GB', 'ES'], 'Dynamic top 2 associations update correctly based on point totals');

    const dynamicEngResolution = EuropeanQualificationResolver.resolve({
      competitionId: 'GB1',
      season: '2025/2026',
      standings: mockStandings,
      coefficientRankings: futureCoefficients,
    });
    assert.equal(dynamicEngResolution.championsLeague.length, 5, 'England dynamically receives 5th CL spot when ranked 1st');
    assert.equal(dynamicEngResolution.championsLeague[4].qualificationMethod, 'EUROPEAN_PERFORMANCE_SPOT');

    const dynamicItResolution = EuropeanQualificationResolver.resolve({
      competitionId: 'IT1',
      season: '2025/2026',
      standings: mockStandings,
      coefficientRankings: futureCoefficients,
    });
    assert.equal(dynamicItResolution.championsLeague.length, 4, 'Italy drops back to 4 CL spots when ranked 3rd');
  });

  // ============================================================================
  // SUITE 3: UEFA TITLEHOLDER ACCESS-LIST REBALANCING & AUTOMATIC QUALIFICATION
  // ============================================================================
  await t.test('3. Titleholder Access-List Rebalancing: Real Madrid (CL) & Atalanta (EL) 2023/24 Cases', () => {
    const laLigaStandings: LeagueStandingRecord[] = [
      { clubId: 'c_real_madrid', position: 1, points: 95, goalDifference: 61, goalsFor: 87 },
      { clubId: 'c_barcelona', position: 2, points: 85, goalDifference: 35, goalsFor: 79 },
      { clubId: 'c_girona', position: 3, points: 81, goalDifference: 39, goalsFor: 85 },
      { clubId: 'c_atletico_madrid', position: 4, points: 76, goalDifference: 27, goalsFor: 70 },
      { clubId: 'c_athletic_club', position: 5, points: 68, goalDifference: 24, goalsFor: 61 },
    ];

    // Case 3.1: Real Madrid won Champions League and La Liga
    const clRebalancing = EuropeanQualificationResolver.resolveTitleholderRebalancing({
      competitionId: 'ES1',
      season: '2023/2024',
      standings: laLigaStandings,
      clTitleholderClubId: 'c_real_madrid',
      championsPathHighestCoefficientClubId: 'c_shakhtar_donetsk',
    });

    assert.equal(clRebalancing.clTitleholderDomesticQualified, true);
    assert.equal(clRebalancing.clRebalancedClubId, 'c_shakhtar_donetsk');
    assert.equal(clRebalancing.clRebalancedStage, 'LEAGUE_PHASE');
    assert.match(clRebalancing.notes[0], /UEFA Annex A\.3\.1/);

    // Case 3.2: Atalanta won Europa League and finished 4th in Serie A
    const serieAStandings: LeagueStandingRecord[] = [
      { clubId: 'c_inter', position: 1, points: 94, goalDifference: 67, goalsFor: 89 },
      { clubId: 'c_milan', position: 2, points: 75, goalDifference: 27, goalsFor: 76 },
      { clubId: 'c_juventus', position: 3, points: 71, goalDifference: 23, goalsFor: 54 },
      { clubId: 'c_atalanta', position: 4, points: 69, goalDifference: 30, goalsFor: 72 },
      { clubId: 'c_bologna', position: 5, points: 68, goalDifference: 22, goalsFor: 54 },
    ];

    const elRebalancing = EuropeanQualificationResolver.resolveTitleholderRebalancing({
      competitionId: 'IT1',
      season: '2023/2024',
      standings: serieAStandings,
      elTitleholderClubId: 'c_atalanta',
      leaguePathHighestCoefficientClubId: 'c_benfica',
      hasEuropeanPerformanceSpot: true,
    });

    assert.equal(elRebalancing.elTitleholderDomesticQualified, true);
    assert.equal(elRebalancing.elRebalancedClubId, 'c_benfica');
    assert.equal(elRebalancing.elRebalancedStage, 'LEAGUE_PHASE');
    assert.match(elRebalancing.notes[0], /UEFA Annex A\.3\.2/);

    // Case 3.3: Titleholder that did NOT qualify domestically (e.g. Sevilla 22/23 winning UEL from 12th in La Liga)
    const midtableStandings: LeagueStandingRecord[] = [
      { clubId: 'c_barcelona', position: 1, points: 88, goalDifference: 50, goalsFor: 70 },
      { clubId: 'c_real_madrid', position: 2, points: 78, goalDifference: 39, goalsFor: 75 },
      { clubId: 'c_atletico_madrid', position: 3, points: 77, goalDifference: 37, goalsFor: 70 },
      { clubId: 'c_real_sociedad', position: 4, points: 71, goalDifference: 16, goalsFor: 51 },
      { clubId: 'c_villarreal', position: 5, points: 64, goalDifference: 19, goalsFor: 59 },
      { clubId: 'c_sevilla', position: 12, points: 49, goalDifference: -6, goalsFor: 47 },
    ];

    const sevillaResolution = EuropeanQualificationResolver.resolve({
      competitionId: 'ES1',
      season: '2022/2023',
      standings: midtableStandings,
      elTitleholderClubId: 'c_sevilla',
    });

    // 4 domestic top clubs + 1 automatic titleholder club = 5 clubs in Champions League
    assert.equal(sevillaResolution.championsLeague.length, 5);
    const sevillaEntry = sevillaResolution.championsLeague.find(c => c.clubId === 'c_sevilla');
    assert.ok(sevillaEntry, 'Sevilla must qualify for Champions League');
    assert.equal(sevillaEntry.qualificationMethod, 'TITLEHOLDER_AUTOMATIC');
    assert.equal(sevillaEntry.entryStage, 'LEAGUE_PHASE');
    assert.match(sevillaEntry.originalCriteria, /UEFA Art\. 3\.03/);
  });

  // ============================================================================
  // SUITE 4: CRYPTOGRAPHIC SHA-256 HASH CHAIN & IMMUTABILITY TAMPER DETECTION
  // ============================================================================
  await t.test('4. Cryptographic Postponement History: SHA-256 Hash Chain & Tamper Detection', async (st) => {
    const calendar = new SeasonCalendar();

    const testFixture: Fixture = {
      id: 'fix_crypto_test_01',
      competitionId: 'GB1',
      season: '2024/2025',
      round: 10,
      homeClubId: 'c_arsenal',
      awayClubId: 'c_chelsea',
      scheduledDate: new Date('2024-10-19T15:00:00.000Z'),
      status: 'SCHEDULED',
      isVerified: false,
      isHistorical: false,
    };

    await st.test('4.1 Sequential postponement and rescheduling builds valid SHA-256 hash chain', () => {
      // Step 1: Postpone fixture
      FixtureScheduler.postponeFixture(
        testFixture,
        'Postponed due to EFL Cup Semi-Final fixture congestion',
        'LEAGUE_OFFICIAL',
        '2024-10-10T12:00:00.000Z'
      );

      assert.equal(testFixture.status, 'POSTPONED');
      assert.equal(testFixture.statusHistory?.length, 1);
      assert.equal(testFixture.statusHistory[0].sequenceNumber, 0);
      assert.equal(testFixture.statusHistory[0].previousHash, GENESIS_HASH);
      assert.ok(testFixture.statusHistory[0].currentHash);
      assert.equal(testFixture.statusHistory[0].authority, 'LEAGUE_OFFICIAL');

      // Step 2: Reschedule fixture
      FixtureScheduler.rescheduleFixture(
        testFixture,
        calendar,
        [testFixture],
        new Date('2024-10-25T15:00:00.000Z'),
        undefined,
        'COMPETITION_SCHEDULING_COMMITTEE',
        '2024-10-11T09:00:00.000Z'
      );

      assert.equal(testFixture.status, 'SCHEDULED');
      assert.equal(testFixture.rescheduledCount, 1);
      assert.equal(testFixture.statusHistory?.length, 2);
      assert.equal(testFixture.statusHistory[1].sequenceNumber, 1);
      assert.equal(testFixture.statusHistory[1].previousHash, testFixture.statusHistory[0].currentHash);
      assert.ok(testFixture.statusHistory[1].currentHash);

      // Step 3: Second postponement
      FixtureScheduler.postponeFixture(
        testFixture,
        'Police Safety Advisory due to municipal civil event',
        'POLICE_SAFETY_ADVISORY',
        '2024-11-01T10:00:00.000Z'
      );

      assert.equal(testFixture.statusHistory?.length, 3);
      assert.equal(testFixture.statusHistory[2].sequenceNumber, 2);
      assert.equal(testFixture.statusHistory[2].previousHash, testFixture.statusHistory[1].currentHash);

      // Step 4: Verify authentic history integrity
      const verification = FixtureScheduler.verifyHistoryIntegrity(testFixture);
      assert.equal(verification.valid, true, `Expected valid cryptographic chain, got errors: ${verification.errors.join('; ')}`);
      assert.equal(verification.errors.length, 0);
    });

    await st.test('4.2 Tamper Detection: Altering reason, date, authority, or sequence number invalidates cryptographic chain', () => {
      // Clone fixture for tamper tests
      const makeFixture = () => JSON.parse(JSON.stringify(testFixture));

      // Tamper 1: Modifying reason
      const tamperedReason = makeFixture();
      tamperedReason.statusHistory[0].reason = 'Arbitrary fabricated weather reason';
      const check1 = FixtureScheduler.verifyHistoryIntegrity(tamperedReason);
      assert.equal(check1.valid, false);
      assert.ok(check1.errors.some(e => e.includes('Tamper detected at index 0')));

      // Tamper 2: Modifying date
      const tamperedDate = makeFixture();
      tamperedDate.statusHistory[1].date = '2025-01-01T15:00:00.000Z';
      const check2 = FixtureScheduler.verifyHistoryIntegrity(tamperedDate);
      assert.equal(check2.valid, false);
      assert.ok(check2.errors.some(e => e.includes('Tamper detected at index 1')));

      // Tamper 3: Modifying authority
      const tamperedAuth = makeFixture();
      tamperedAuth.statusHistory[2].authority = 'LEAGUE_OFFICIAL';
      const check3 = FixtureScheduler.verifyHistoryIntegrity(tamperedAuth);
      assert.equal(check3.valid, false);
      assert.ok(check3.errors.some(e => e.includes('Tamper detected at index 2')));

      // Tamper 4: Modifying previousHash (broken linkage)
      const tamperedLink = makeFixture();
      tamperedLink.statusHistory[1].previousHash = 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';
      const check4 = FixtureScheduler.verifyHistoryIntegrity(tamperedLink);
      assert.equal(check4.valid, false);
      assert.ok(check4.errors.some(e => e.includes('Cryptographic chain broken at index 1')));

      // Tamper 5: Modifying sequenceNumber
      const tamperedSeq = makeFixture();
      tamperedSeq.statusHistory[2].sequenceNumber = 99;
      const check5 = FixtureScheduler.verifyHistoryIntegrity(tamperedSeq);
      assert.equal(check5.valid, false);
      assert.ok(check5.errors.some(e => e.includes('Sequence number mismatch at index 2')));
    });

    await st.test('4.3 Authority Role-Based Access Control: Unauthorized roles strictly rejected', () => {
      const freshFixture: Fixture = {
        id: 'fix_rbac_test',
        competitionId: 'GB1',
        season: '2024/2025',
        round: 1,
        homeClubId: 'c_arsenal',
        awayClubId: 'c_chelsea',
        scheduledDate: new Date('2024-08-17T15:00:00.000Z'),
        status: 'SCHEDULED',
        isVerified: false,
        isHistorical: false,
      };

      // Unauthorized authority strings
      assert.throws(() => {
        FixtureScheduler.postponeFixture(freshFixture, 'Heavy snow', 'UNAUTHORIZED_USER');
      }, /AuthorizationFailed/);

      assert.throws(() => {
        FixtureScheduler.postponeFixture(freshFixture, 'Heavy snow', 'CLUB_MANAGER');
      }, /AuthorizationFailed/);

      assert.throws(() => {
        FixtureScheduler.postponeFixture(freshFixture, 'Heavy snow', 'FAN_FORUM_MOD');
      }, /AuthorizationFailed/);

      // Authorized roles succeed
      for (const role of AUTHORIZED_SCHEDULING_ROLES) {
        assert.doesNotThrow(() => {
          FixtureScheduler.validateAuthority(role);
        });
      }
    });
  });

  // ============================================================================
  // SUITE 5: CROSS-COMPETITION FULL CALENDAR SCHEDULING WITH CONSTRAINTS
  // ============================================================================
  await t.test('5. Cross-Competition Calendar: Domestic League, Midweek European, FIFA Windows & Stadium Sharing', () => {
    const calendar = new SeasonCalendar();

    // 20 clubs
    const clubIds = Array.from({ length: 20 }, (_, i) => `c_sched_${i + 1}`);

    // Constraint: Club 1 and Club 2 share the same stadium (e.g. Inter and AC Milan at San Siro)
    const sanSiroConstraint: PairedClubConstraint = {
      clubA: 'c_sched_1',
      clubB: 'c_sched_2',
      reason: 'SHARED_STADIUM',
    };

    // Generate full double round-robin
    const fixtures = RoundRobinGenerator.generateDoubleRoundRobin('IT1', '2024/2025', clubIds, calendar, {
      pairedClubConstraints: [sanSiroConstraint],
    });
    assert.equal(fixtures.length, 380, 'Must schedule 380 league fixtures');

    // Verification 1: Zero fixtures during international windows (isInternationalBreak === false)
    for (const f of fixtures) {
      const matchDate = new Date(f.scheduledDate);
      const isBreak = calendar.isInternationalBreak(matchDate);
      assert.equal(isBreak, false, `Fixture ${f.id} scheduled on date ${f.scheduledDate} inside an international window!`);
    }

    // Verification 2: Stadium Sharing - Paired clubs never have home fixtures on the exact same date
    const homeDatesClub1 = new Set(
      fixtures.filter(f => f.homeClubId === 'c_sched_1').map(f => new Date(f.scheduledDate).toISOString().split('T')[0])
    );
    const homeDatesClub2 = new Set(
      fixtures.filter(f => f.homeClubId === 'c_sched_2').map(f => new Date(f.scheduledDate).toISOString().split('T')[0])
    );

    for (const d of homeDatesClub1) {
      assert.equal(homeDatesClub2.has(d), false, `Stadium conflict at San Siro on date ${d}: both clubs scheduled at home!`);
    }

    // Verification 3: 48-Hour Recovery Window - No club plays two matches within 48 hours
    const clubFixturesMap = new Map<string, Fixture[]>();
    for (const f of fixtures) {
      if (!clubFixturesMap.has(f.homeClubId)) clubFixturesMap.set(f.homeClubId, []);
      if (!clubFixturesMap.has(f.awayClubId)) clubFixturesMap.set(f.awayClubId, []);
      clubFixturesMap.get(f.homeClubId)!.push(f);
      clubFixturesMap.get(f.awayClubId)!.push(f);
    }

    for (const [clubId, cFixtures] of clubFixturesMap.entries()) {
      const sortedMatches = [...cFixtures].sort(
        (a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime()
      );

      for (let i = 0; i < sortedMatches.length - 1; i++) {
        const t1 = new Date(sortedMatches[i].scheduledDate).getTime();
        const t2 = new Date(sortedMatches[i + 1].scheduledDate).getTime();
        const diffHours = (t2 - t1) / (1000 * 60 * 60);

        assert.ok(
          diffHours >= 48,
          `Club ${clubId} has insufficient recovery between ${sortedMatches[i].id} and ${sortedMatches[i + 1].id}: ${diffHours}h (minimum 48h required)`
        );
      }
    }
  });

  // ============================================================================
  // SUITE 6: ACTUAL SQLITE CAREER SAVE/LOAD PERSISTENCE
  // ============================================================================
  await t.test('6. SQLite Persistence: Postponed Fixtures & Cryptographic Audit Chains survive save & reload from disk', async () => {
    // 1. Get real clubs from SQLite database
    const clubList = await ClubService.listClubs({ page: 1, limit: 10, sortBy: 'name', sortOrder: 'asc' });
    const selectedClub = clubList.clubs[0];
    assert.ok(selectedClub, 'Database must have at least one club');

    // 2. Initialize a career in SQLite
    const initResult = await CareerService.createCareer({
      managerName: 'Mikel Arteta',
      nationality: 'Spain',
      tacticalPhilosophy: 'POSSESSION_CONTROL',
      clubId: selectedClub.id,
    });
    const saveId = initResult.saveId;
    assert.ok(saveId, 'Career save must be initialized with unique saveId');

    // 3. Load career world from SQLite
    const { world, metadata } = await CareerService.loadCareerWorld(saveId);
    assert.ok(world.fixtures.length > 0, 'World must contain scheduled fixtures');

    // 4. Select or create a future scheduled fixture to postpone and reschedule
    let targetFixture = world.fixtures.find(f => f.status === 'SCHEDULED' && !f.isHistorical && !f.isVerified);
    if (!targetFixture) {
      targetFixture = {
        id: 'fix_sqlite_test_001',
        competitionId: 'GB1',
        season: '2024/2025',
        round: 1,
        homeClubId: selectedClub.id,
        awayClubId: clubList.clubs[1].id,
        scheduledDate: new Date('2024-09-14T15:00:00.000Z'),
        status: 'SCHEDULED',
        isVerified: false,
        isHistorical: false,
        scheduleProvenance: 'PROCEDURALLY_GENERATED_SCHEDULE',
      };
      world.fixtures.push(targetFixture);
    }
    assert.ok(targetFixture, 'Must find or create a scheduled procedurally generated fixture');

    const originalScheduledDateStr = typeof targetFixture.scheduledDate === 'string'
      ? targetFixture.scheduledDate
      : targetFixture.scheduledDate.toISOString();

    // 5. Apply authorized postponement with cryptographic SHA-256 hash chain
    FixtureScheduler.postponeFixture(
      targetFixture,
      'Severe weather advisory and municipal transit shutdown',
      'COMPETITION_GOVERNANCE_BOARD',
      '2024-09-01T10:00:00.000Z'
    );

    // 6. Apply authorized rescheduling to new date
    const targetRescheduleDate = new Date('2024-11-20T19:45:00.000Z');
    FixtureScheduler.rescheduleFixtureToDate(
      targetFixture,
      targetRescheduleDate,
      'Rescheduled to midweek reserve match slot',
      'COMPETITION_SCHEDULING_COMMITTEE',
      '2024-09-02T14:00:00.000Z'
    );

    assert.equal(targetFixture.status, 'SCHEDULED');
    assert.equal(targetFixture.rescheduledCount, 1);
    assert.equal(targetFixture.statusHistory?.length, 2);

    // Verify in-memory cryptographic integrity
    const inMemoryCheck = FixtureScheduler.verifyHistoryIntegrity(targetFixture);
    assert.equal(inMemoryCheck.valid, true, `In-memory check failed: ${inMemoryCheck.errors.join('; ')}`);

    // 7. Persist modified world directly into SQLite save_games table
    await CareerService.saveCareerWorld(saveId, world, metadata);

    // 8. Re-load from SQLite database into an entirely fresh FootballWorld instance
    const reloaded = await CareerService.loadCareerWorld(saveId);
    const reloadedFixture = reloaded.world.fixtures.find(f => f.id === targetFixture.id);
    assert.ok(reloadedFixture, `Reloaded world must contain fixture ${targetFixture.id}`);

    // 9. Assert 100% fidelity of postponed/rescheduled fixture state from SQLite
    assert.equal(reloadedFixture.id, targetFixture.id);
    assert.equal(reloadedFixture.rescheduledCount, 1, 'rescheduledCount must be 1');

    const reloadedOrigDateStr = typeof reloadedFixture.originalScheduledDate === 'string'
      ? reloadedFixture.originalScheduledDate
      : reloadedFixture.originalScheduledDate?.toISOString();
    assert.equal(reloadedOrigDateStr, originalScheduledDateStr, 'originalScheduledDate must survive SQLite round-trip');

    // 10. Assert complete cryptographic SHA-256 hash chain survived SQLite persistence
    assert.ok(reloadedFixture.statusHistory, 'statusHistory must exist in reloaded fixture');
    assert.equal(reloadedFixture.statusHistory.length, 2, 'Must have 2 history entries');

    const [h0, h1] = reloadedFixture.statusHistory;
    assert.equal(h0.sequenceNumber, 0);
    assert.equal(h0.previousHash, GENESIS_HASH);
    assert.equal(h0.newStatus, 'POSTPONED');
    assert.equal(h0.authority, 'COMPETITION_GOVERNANCE_BOARD');
    assert.ok(h0.currentHash);

    assert.equal(h1.sequenceNumber, 1);
    assert.equal(h1.previousHash, h0.currentHash, 'Hash linkage must be preserved');
    assert.equal(h1.newStatus, 'RESCHEDULED');
    assert.equal(h1.authority, 'COMPETITION_SCHEDULING_COMMITTEE');
    assert.ok(h1.currentHash);

    // 11. Run cryptographic integrity verification on the reloaded SQLite fixture
    const diskCheck = FixtureScheduler.verifyHistoryIntegrity(reloadedFixture);
    assert.equal(diskCheck.valid, true, `Cryptographic chain failed after SQLite reload: ${diskCheck.errors.join('; ')}`);
    assert.equal(diskCheck.errors.length, 0);
  });

});
