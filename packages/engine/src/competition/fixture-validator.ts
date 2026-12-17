import { Fixture } from '../types/index.js';
import { CompetitionSeasonConfig } from './competition-config.js';

export interface FixtureValidationIssue {
  severity: 'ERROR' | 'WARNING';
  code: string;
  fixtureId?: string;
  round?: number;
  message: string;
}

export interface FixtureValidationReport {
  competitionId: string;
  season: string;
  isValid: boolean;
  totalFixturesCount: number;
  expectedFixturesCount: number;
  completedFixturesCount: number;
  scheduledFixturesCount: number;
  postponedFixturesCount: number;
  cancelledFixturesCount: number;
  uniqueClubCount: number;
  expectedClubCount: number;
  uniqueRoundsCount: number;
  expectedRoundsCount: number;
  homeAwayBalanceValid: boolean;
  pairingCompletenessValid: boolean;
  noSelfFixtures: boolean;
  noDuplicatePairings: boolean;
  datesWithinSeasonBounds: boolean;
  provenanceBreakdown: {
    officialHistoricalCount: number;
    procedurallyGeneratedCount: number;
    unverifiedCount: number;
  };
  issues: FixtureValidationIssue[];
}

export class FixtureValidator {
  /**
   * Validates a competition's fixtures against its mathematical rules and season configuration.
   */
  public static validateSchedule(
    fixtures: Fixture[],
    config: CompetitionSeasonConfig,
    validClubIds?: string[]
  ): FixtureValidationReport {
    const issues: FixtureValidationIssue[] = [];

    // Filter to this competition and season
    const compFixtures = fixtures.filter(
      f => f.competitionId === config.competitionId && f.season === config.season
    );

    const totalCount = compFixtures.length;
    let completedCount = 0;
    let scheduledCount = 0;
    let postponedCount = 0;
    let cancelledCount = 0;

    let officialHistCount = 0;
    let procGenCount = 0;
    let unverifiedCount = 0;

    const seenClubs = new Set<string>();
    const seenRounds = new Set<number>();
    const directedPairings = new Map<string, string[]>(); // key: home_away -> fixtureIds
    const roundsClubs = new Map<number, Set<string>>(); // round -> Set of clubIds
    const homeMatchesPerClub = new Map<string, number>();
    const awayMatchesPerClub = new Map<string, number>();

    let noSelfFixtures = true;
    let datesWithinBounds = true;

    const seasonStart = new Date(config.seasonStartDate).getTime();
    const seasonEnd = new Date(config.seasonEndDate).getTime();

    const validClubsSet = validClubIds ? new Set(validClubIds) : null;

    for (const f of compFixtures) {
      // Status counts
      if (f.status === 'COMPLETED') completedCount++;
      else if (f.status === 'POSTPONED') postponedCount++;
      else if (f.status === 'CANCELLED') cancelledCount++;
      else scheduledCount++;

      // Provenance counts
      if (f.scheduleProvenance === 'OFFICIAL_HISTORICAL_INGESTION' || f.isHistorical) {
        officialHistCount++;
      } else if (f.scheduleProvenance === 'PROCEDURALLY_GENERATED_SCHEDULE') {
        procGenCount++;
      }
      if (!f.isVerified && f.scheduleProvenance !== 'PROCEDURALLY_GENERATED_SCHEDULE') {
        unverifiedCount++;
      }

      seenClubs.add(f.homeClubId);
      seenClubs.add(f.awayClubId);
      seenRounds.add(f.round);

      // Check valid club references
      if (validClubsSet) {
        if (!validClubsSet.has(f.homeClubId)) {
          issues.push({
            severity: 'ERROR',
            code: 'INVALID_CLUB_REFERENCE',
            fixtureId: f.id,
            message: `Home club "${f.homeClubId}" is not registered in competition ${config.competitionId}`,
          });
        }
        if (!validClubsSet.has(f.awayClubId)) {
          issues.push({
            severity: 'ERROR',
            code: 'INVALID_CLUB_REFERENCE',
            fixtureId: f.id,
            message: `Away club "${f.awayClubId}" is not registered in competition ${config.competitionId}`,
          });
        }
      }

      // Check self-fixtures
      if (f.homeClubId === f.awayClubId) {
        noSelfFixtures = false;
        issues.push({
          severity: 'ERROR',
          code: 'SELF_FIXTURE',
          fixtureId: f.id,
          round: f.round,
          message: `Club "${f.homeClubId}" is scheduled to play against itself in round ${f.round}`,
        });
      }

      // Check duplicate pairing
      const pairKey = `${f.homeClubId}__vs__${f.awayClubId}`;
      const existing = directedPairings.get(pairKey) || [];
      existing.push(f.id);
      directedPairings.set(pairKey, existing);

      // Check round participation
      if (!roundsClubs.has(f.round)) {
        roundsClubs.set(f.round, new Set());
      }
      const roundClubSet = roundsClubs.get(f.round)!;
      if (roundClubSet.has(f.homeClubId)) {
        issues.push({
          severity: 'ERROR',
          code: 'CLUB_MULTIPLE_FIXTURES_IN_ROUND',
          fixtureId: f.id,
          round: f.round,
          message: `Home club "${f.homeClubId}" has multiple fixtures scheduled in round ${f.round}`,
        });
      }
      if (roundClubSet.has(f.awayClubId)) {
        issues.push({
          severity: 'ERROR',
          code: 'CLUB_MULTIPLE_FIXTURES_IN_ROUND',
          fixtureId: f.id,
          round: f.round,
          message: `Away club "${f.awayClubId}" has multiple fixtures scheduled in round ${f.round}`,
        });
      }
      roundClubSet.add(f.homeClubId);
      roundClubSet.add(f.awayClubId);

      // Home/Away counts
      homeMatchesPerClub.set(f.homeClubId, (homeMatchesPerClub.get(f.homeClubId) || 0) + 1);
      awayMatchesPerClub.set(f.awayClubId, (awayMatchesPerClub.get(f.awayClubId) || 0) + 1);

      // Date bounds
      const fDate = new Date(f.scheduledDate).getTime();
      if (isNaN(fDate) || fDate < seasonStart || fDate > seasonEnd) {
        datesWithinBounds = false;
        issues.push({
          severity: 'WARNING',
          code: 'DATE_OUT_OF_BOUNDS',
          fixtureId: f.id,
          round: f.round,
          message: `Fixture date ${String(f.scheduledDate)} is outside configured season bounds (${config.seasonStartDate} to ${config.seasonEndDate})`,
        });
      }
    }

    // Duplicate pairings check
    let noDuplicatePairings = true;
    for (const [pairKey, fixIds] of directedPairings.entries()) {
      if (fixIds.length > 1) {
        noDuplicatePairings = false;
        issues.push({
          severity: 'ERROR',
          code: 'DUPLICATE_PAIRING',
          message: `Pairing ${pairKey} occurs ${fixIds.length} times (Fixtures: ${fixIds.join(', ')})`,
        });
      }
    }

    // Double round-robin specific checks
    let pairingCompletenessValid = true;
    let homeAwayBalanceValid = true;

    if (config.format === 'DOUBLE_ROUND_ROBIN') {
      const clubsList = Array.from(seenClubs);
      const expectedPerHalf = config.participantsCount - 1;

      // Check that for every A != B, both (A, B) and (B, A) exist
      for (let i = 0; i < clubsList.length; i++) {
        for (let j = 0; j < clubsList.length; j++) {
          if (i === j) continue;
          const a = clubsList[i];
          const b = clubsList[j];
          const directPair = `${a}__vs__${b}`;
          if (!directedPairings.has(directPair)) {
            pairingCompletenessValid = false;
            issues.push({
              severity: 'WARNING',
              code: 'MISSING_PAIRING',
              message: `Missing pairing: ${a} (Home) vs ${b} (Away)`,
            });
          }
        }
      }

      // Check home/away balance per club
      for (const clubId of clubsList) {
        const hCount = homeMatchesPerClub.get(clubId) || 0;
        const aCount = awayMatchesPerClub.get(clubId) || 0;
        if (hCount !== expectedPerHalf || aCount !== expectedPerHalf) {
          homeAwayBalanceValid = false;
          issues.push({
            severity: 'WARNING',
            code: 'HOME_AWAY_IMBALANCE',
            message: `Club "${clubId}" has ${hCount} home and ${aCount} away fixtures (Expected: ${expectedPerHalf} home, ${expectedPerHalf} away)`,
          });
        }
      }
    }

    // Mathematical total fixture count check
    if (totalCount !== config.totalFixturesExpected) {
      issues.push({
        severity: totalCount === 0 ? 'WARNING' : 'ERROR',
        code: 'FIXTURE_COUNT_MISMATCH',
        message: `Total fixtures (${totalCount}) does not match expected (${config.totalFixturesExpected}) for ${config.name} ${config.season}`,
      });
    }

    const hasErrors = issues.some(i => i.severity === 'ERROR');

    return {
      competitionId: config.competitionId,
      season: config.season,
      isValid: !hasErrors,
      totalFixturesCount: totalCount,
      expectedFixturesCount: config.totalFixturesExpected,
      completedFixturesCount: completedCount,
      scheduledFixturesCount: scheduledCount,
      postponedFixturesCount: postponedCount,
      cancelledFixturesCount: cancelledCount,
      uniqueClubCount: seenClubs.size,
      expectedClubCount: config.participantsCount,
      uniqueRoundsCount: seenRounds.size,
      expectedRoundsCount: config.totalMatchdays,
      homeAwayBalanceValid,
      pairingCompletenessValid,
      noSelfFixtures,
      noDuplicatePairings,
      datesWithinSeasonBounds: datesWithinBounds,
      provenanceBreakdown: {
        officialHistoricalCount: officialHistCount,
        procedurallyGeneratedCount: procGenCount,
        unverifiedCount,
      },
      issues,
    };
  }
}
