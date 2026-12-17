import { Fixture, SimClub } from '../types/index.js';
import { AbandonedKnockoutResolution } from '../club/club-org-types.js';

export class KnockoutResolutionEngine {
  /**
   * Resolves an ABANDONED knockout fixture deterministically without mutating
   * or overwriting the original abandoned fixture's history or status.
   * On first abandonment, schedules an independent REPLAY fixture (7 days later).
   * On repeated abandonment (replay also abandoned), issues a documented
   * SIMULATED_ADMINISTRATIVE_POLICY terminal decision so the bracket never deadlocks.
   */
  public static resolveAbandonedFixture(params: {
    fixture: Fixture;
    allFixtures: Fixture[];
    existingResolutions: AbandonedKnockoutResolution[];
    clubs: SimClub[];
    currentDate: string;
    preferAdministrativeDecision?: boolean;
    nonOffendingClubId?: string;
  }): {
    resolution: AbandonedKnockoutResolution;
    replacementFixture?: Fixture;
  } {
    const {
      fixture,
      allFixtures,
      existingResolutions,
      clubs,
      currentDate,
      preferAdministrativeDecision = false,
      nonOffendingClubId,
    } = params;

    if (fixture.status !== 'ABANDONED') {
      throw new Error(`Fixture ${fixture.id} is not ABANDONED (status: ${fixture.status})`);
    }

    const alreadyResolved = existingResolutions.find((r) => r.fixtureId === fixture.id);
    if (alreadyResolved) {
      const existingReplacement = alreadyResolved.replacementFixtureId
        ? allFixtures.find((f) => f.id === alreadyResolved.replacementFixtureId)
        : undefined;
      return { resolution: alreadyResolved, replacementFixture: existingReplacement };
    }

    // Check if this fixture is itself already a replay of an earlier abandoned fixture
    const isAlreadyReplay = existingResolutions.some(
      (r) => r.replacementFixtureId === fixture.id
    );

    if (!isAlreadyReplay && !preferAdministrativeDecision) {
      const baseDate = new Date(`${currentDate}T00:00:00Z`);
      baseDate.setUTCDate(baseDate.getUTCDate() + 7);
      const replacementId = `${fixture.id}_replay_${existingResolutions.length + 1}`;

      const replacementFixture: Fixture = {
        id: replacementId,
        competitionId: fixture.competitionId,
        season: fixture.season,
        round: fixture.round,
        homeClubId: fixture.homeClubId,
        awayClubId: fixture.awayClubId,
        scheduledDate: baseDate,
        status: 'SCHEDULED',
        isVerified: false,
        leg: fixture.leg,
      };

      allFixtures.push(replacementFixture);

      const resolution: AbandonedKnockoutResolution = {
        fixtureId: fixture.id,
        competitionId: fixture.competitionId,
        season: fixture.season,
        round: fixture.round,
        decision: 'REPLAY',
        provenance: 'SIMULATED_ADMINISTRATIVE_POLICY',
        reason:
          'Abandoned knockout fixture scheduled for an independent replay under simulated competition committee policy. Original abandoned match record preserved.',
        replacementFixtureId: replacementId,
        resolvedAtDate: currentDate,
      };

      existingResolutions.push(resolution);
      return { resolution, replacementFixture };
    }

    // Terminal administrative decision (repeated abandonment or explicit committee ruling)
    let winnerClubId = nonOffendingClubId;
    if (!winnerClubId || (winnerClubId !== fixture.homeClubId && winnerClubId !== fixture.awayClubId)) {
      // If one side was leading at abandonment or fallback deterministically to higher-rep / home club
      const hScore = fixture.homeScore ?? 0;
      const aScore = fixture.awayScore ?? 0;
      if (hScore !== aScore) {
        winnerClubId = hScore > aScore ? fixture.homeClubId : fixture.awayClubId;
      } else {
        const homeRep = clubs.find((c) => c.id === fixture.homeClubId)?.reputation ?? 50;
        const awayRep = clubs.find((c) => c.id === fixture.awayClubId)?.reputation ?? 50;
        winnerClubId = homeRep >= awayRep ? fixture.homeClubId : fixture.awayClubId;
      }
    }

    const resolution: AbandonedKnockoutResolution = {
      fixtureId: fixture.id,
      competitionId: fixture.competitionId,
      season: fixture.season,
      round: fixture.round,
      decision: 'ADMINISTRATIVE_DECISION',
      provenance: 'SIMULATED_ADMINISTRATIVE_POLICY',
      reason: isAlreadyReplay
        ? 'Repeated abandonment on replay; competition committee awarded administrative tie progression under simulated policy.'
        : 'Competition committee awarded administrative tie progression under simulated policy. Original abandoned match record preserved.',
      winnerClubId,
      resolvedAtDate: currentDate,
    };

    existingResolutions.push(resolution);
    return { resolution };
  }
}
