import { SimPlayer } from '../types/index.js';
import { CongestionCheckResult } from '../calendar/types.js';
import { ManagerProfile, TacticalDecisionContext } from './manager-types.js';

export type PlayerImportance = 'KEY_PLAYER' | 'FIRST_TEAM' | 'ROTATION' | 'RESERVE';

export interface PlayerRotationAssessment {
  player: SimPlayer;
  importance: PlayerImportance;
  condition: number;
  shouldRest: boolean;
  reason?: string;
}

export class RotationEngine {
  /**
   * Assesses squad fatigue and context to determine which players should be rested for a match.
   */
  public static evaluateSquadRotation(
    squad: SimPlayer[],
    profile: ManagerProfile,
    congestion?: CongestionCheckResult,
    context?: TacticalDecisionContext
  ): { restedPlayerIds: string[]; assessments: PlayerRotationAssessment[] } {
    const assessments: PlayerRotationAssessment[] = [];
    const restedPlayerIds: string[] = [];

    // Sort squad by OVR to classify hierarchy
    const sortedSquad = [...squad].sort((a, b) => b.overallRating - a.overallRating);
    const topTierCount = Math.min(4, Math.floor(squad.length * 0.25));

    // Determine upcoming big match context
    const hasUpcomingBigMatch =
      context?.upcomingMatchInDays !== undefined &&
      context.upcomingMatchInDays <= 4 &&
      (context.upcomingOpponentReputation ?? 70) >= 82 &&
      (context.fixtureImportance === 'LOW' || (context.competitionPriority ?? 3) <= 2);

    const isSevereCongestion = congestion?.severity === 'SEVERE';
    const isModerateCongestion = congestion?.severity === 'MODERATE';
    const rotationAggressiveness = profile.squadRotationTendency / 100; // 0.0 to 1.0
    const aiQualityBonus = Math.round(((context?.aiRotationQuality ?? 1.0) - 1.0) * 10);

    let restedCount = 0;
    const maxRestedAllowed = 4; // Crucial guardrail: never rotate more than 4 starters at once

    for (let i = 0; i < sortedSquad.length; i++) {
      const p = sortedSquad[i];
      const cond = p.condition ?? 100;

      // Classify player importance
      let importance: PlayerImportance = 'RESERVE';
      if (i < topTierCount) {
        importance = 'KEY_PLAYER';
      } else if (i < 11) {
        importance = 'FIRST_TEAM';
      } else if (i < 18) {
        importance = 'ROTATION';
      }

      let shouldRest = false;
      let reason: string | undefined;

      // 1. Critical Fatigue Guard: Any player with condition < 75 must be rested to prevent injury
      if (cond < 75 && p.primaryPosition !== 'GK') {
        shouldRest = true;
        reason = `Critical fatigue (${cond}% condition)`;
      }
      // 2. Preserving Key Players for upcoming high-stakes fixture
      else if (hasUpcomingBigMatch && importance === 'KEY_PLAYER' && restedCount < maxRestedAllowed) {
        shouldRest = true;
        reason = `Rested for upcoming high-priority match vs top rival in ${context?.upcomingMatchInDays} days`;
      }
      // 3. Fixture Congestion with moderate fatigue
      else if ((isSevereCongestion || isModerateCongestion) && cond < 84 + Math.max(0, aiQualityBonus) && p.primaryPosition !== 'GK') {
        // Higher rotation tendency managers rest players more readily
        const threshold = (isSevereCongestion ? 86 : 82 + Math.round(rotationAggressiveness * 4)) + aiQualityBonus;
        if (cond <= threshold && restedCount < maxRestedAllowed) {
          shouldRest = true;
          reason = `Fixture congestion (${congestion?.restHours ?? 48}h rest, ${cond}% fitness)`;
        }
      }

      if (shouldRest && restedCount < maxRestedAllowed) {
        restedCount++;
        restedPlayerIds.push(p.id);
      } else {
        shouldRest = false;
      }

      assessments.push({
        player: p,
        importance,
        condition: cond,
        shouldRest,
        reason,
      });
    }

    return { restedPlayerIds, assessments };
  }
}
