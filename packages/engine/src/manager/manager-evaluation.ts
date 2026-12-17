import { TeamLineup } from '../types/index.js';
import { ManagerProfile } from './manager-types.js';

export interface SelectionValidationReport {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  startersCount: number;
  substitutesCount: number;
  hasExactlyOneGoalkeeper: boolean;
  hasNoInjuredPlayers: boolean;
  hasNoSuspendedPlayers: boolean;
  hasDuplicatePlayers: boolean;
  averageStartingOvr: number;
  averageStartingCondition: number;
}

export class ManagerEvaluation {
  /**
   * Rigorously validates a team selection lineup against football simulation rules.
   */
  public static validateSelection(
    lineup: TeamLineup
  ): SelectionValidationReport {
    const errors: string[] = [];
    const warnings: string[] = [];

    const starters = lineup.starters;
    const substitutes = lineup.substitutes;

    // 1. Exactly 11 starters
    if (starters.length !== 11) {
      errors.push(`Starting XI must contain exactly 11 players, found ${starters.length}`);
    }

    // 2. Exactly 1 Goalkeeper among starters
    const gkCount = starters.filter(p => p.primaryPosition === 'GK').length;
    const hasExactlyOneGK = gkCount === 1;
    if (gkCount === 0) {
      errors.push('No primary Goalkeeper in starting XI');
    } else if (gkCount > 1) {
      errors.push(`Multiple Goalkeepers (${gkCount}) in starting XI`);
    }

    // 3. No duplicates between starters and substitutes
    const starterIds = new Set(starters.map(p => p.id));
    const duplicateStarter = starterIds.size !== starters.length;
    if (duplicateStarter) {
      errors.push('Duplicate player IDs detected within starting XI');
    }

    let duplicateAcross = false;
    for (const sub of substitutes) {
      if (starterIds.has(sub.id)) {
        errors.push(`Player ${sub.id} appears in both starting XI and substitutes`);
        duplicateAcross = true;
      }
    }

    // 4. Injured player verification
    const injuredInStarters = starters.filter(
      p => p.isInjured || (p.injuryWeeksRemaining && p.injuryWeeksRemaining > 0)
    );
    const injuredInSubs = substitutes.filter(
      p => p.isInjured || (p.injuryWeeksRemaining && p.injuryWeeksRemaining > 0)
    );
    const hasNoInjured = injuredInStarters.length === 0 && injuredInSubs.length === 0;
    if (!hasNoInjured) {
      errors.push(
        `Injured players selected: ${[...injuredInStarters, ...injuredInSubs].map(p => p.name).join(', ')}`
      );
    }

    // 5. Suspended player verification
    const suspendedInStarters = starters.filter(
      p => p.isSuspended || (p.suspensionMatchesRemaining && p.suspensionMatchesRemaining > 0)
    );
    const suspendedInSubs = substitutes.filter(
      p => p.isSuspended || (p.suspensionMatchesRemaining && p.suspensionMatchesRemaining > 0)
    );
    const hasNoSuspended = suspendedInStarters.length === 0 && suspendedInSubs.length === 0;
    if (!hasNoSuspended) {
      errors.push(
        `Suspended players selected: ${[...suspendedInStarters, ...suspendedInSubs].map(p => p.name).join(', ')}`
      );
    }

    // 6. Metrics
    const avgOvr =
      starters.length > 0
        ? Math.round((starters.reduce((acc, p) => acc + p.overallRating, 0) / starters.length) * 10) / 10
        : 0;
    const avgCond =
      starters.length > 0
        ? Math.round((starters.reduce((acc, p) => acc + (p.condition ?? 100), 0) / starters.length) * 10) / 10
        : 0;

    if (avgCond < 80) {
      warnings.push(`Low average starting condition: ${avgCond}%`);
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      startersCount: starters.length,
      substitutesCount: substitutes.length,
      hasExactlyOneGoalkeeper: hasExactlyOneGK,
      hasNoInjuredPlayers: hasNoInjured,
      hasNoSuspendedPlayers: hasNoSuspended,
      hasDuplicatePlayers: duplicateStarter || duplicateAcross,
      averageStartingOvr: avgOvr,
      averageStartingCondition: avgCond,
    };
  }

  /**
   * Measures tactical alignment between manager preferences and resulting tactical setup.
   */
  public static evaluateTacticalAlignment(lineup: TeamLineup, profile: ManagerProfile): number {
    let score = 0;
    let max = 4;

    if (profile.preferredFormations.includes(lineup.tactics.formation)) score++;
    if (lineup.tactics.mentality === profile.attackingMentality || lineup.tactics.mentality === profile.defensiveMentality) score++;
    if (lineup.tactics.pressingIntensity === profile.pressingIntensity) score++;
    if (lineup.tactics.tempo === profile.preferredPlayingStyle.tempo) score++;

    return Math.round((score / max) * 100);
  }
}
