import { SimPlayer } from '../types/index.js';
import { MatchStateSnapshot, SubstitutionDecision, ManagerProfile } from './manager-types.js';
import { SquadSelector } from './squad-selector.js';
import { TacticalEngine } from './tactical-engine.js';

export class SubstitutionEngine {
  /**
   * Evaluates match state snapshot and returns a substitution decision and tactical adjustment if warranted.
   */
  public static evaluateSubstitution(
    snapshot: MatchStateSnapshot,
    profile: ManagerProfile
  ): SubstitutionDecision {
    const {
      minute,
      scoreFor,
      scoreAgainst,
      activePlayers,
      benchPlayers,
      sentOffPlayerIds,
      subsUsed,
      maxSubs,
      currentTactics,
      isExtraTime,
    } = snapshot;

    // 1. Rule Check: Remaining substitutions
    const effectiveMaxSubs = isExtraTime ? maxSubs + 1 : maxSubs;
    if (subsUsed >= effectiveMaxSubs || benchPlayers.length === 0) {
      return { shouldSubstitute: false };
    }

    const scoreDiff = scoreFor - scoreAgainst;
    const isTrailing = scoreDiff < 0;
    const isLeading = scoreDiff > 0;
    const eligibleActives = activePlayers.filter(p => !sentOffPlayerIds.includes(p.id));

    // 2. Scenario A: Red Card adjustment
    const hasRedCard = sentOffPlayerIds.length > 0;
    if (hasRedCard) {
      const activeDefenders = eligibleActives.filter(p => ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.primaryPosition));
      const benchDefenders = benchPlayers.filter(p => ['CB', 'LB', 'RB'].includes(p.primaryPosition));

      // If fewer than 4 defenders on pitch and defender available on bench
      if (activeDefenders.length < 4 && benchDefenders.length > 0) {
        // Sacrifice an attacking player (winger/striker)
        const sacPlayer = eligibleActives
          .filter(p => ['ST', 'LW', 'RW', 'CAM'].includes(p.primaryPosition))
          .sort((a, b) => a.condition - b.condition)[0];

        if (sacPlayer) {
          const subIn = benchDefenders[0];
          const newTactics = TacticalEngine.adaptTacticsInMatch(currentTactics, scoreDiff, minute, profile, true);
          return {
            shouldSubstitute: true,
            playerOut: sacPlayer,
            playerIn: subIn,
            reason: `Tactical reshuffle following red card: ${subIn.name} on for ${sacPlayer.name}`,
            tacticalAdjustment: newTactics,
          };
        }
      }
    }

    // 3. Scenario B: Extreme fatigue or injury risk (condition < 68)
    const fatigued = eligibleActives
      .filter(p => p.primaryPosition !== 'GK' && p.condition < 68)
      .sort((a, b) => a.condition - b.condition)[0];

    if (fatigued) {
      // Find best compatible substitute on bench
      const bestSub = this.findBestBenchReplacement(benchPlayers, fatigued);
      if (bestSub) {
        return {
          shouldSubstitute: true,
          playerOut: fatigued,
          playerIn: bestSub,
          reason: `Fitness substitution: ${bestSub.name} on for fatigued ${fatigued.name} (${Math.round(fatigued.condition)}% condition)`,
        };
      }
    }

    // 4. Scenario C: Substitution timing threshold
    const timingStart = profile.substitutionTendency.timingStartMinute;
    if (minute < timingStart) {
      return { shouldSubstitute: false };
    }

    // 5. Scenario D: Trailing in match (Chasing an equalizer / winner)
    if (isTrailing && minute >= 60) {
      // Sub off tired defensive or midfield player for fresh attacker
      const candidatesOut = eligibleActives
        .filter(p => p.primaryPosition !== 'GK' && !['ST', 'CF'].includes(p.primaryPosition))
        .sort((a, b) => a.condition - b.condition);

      const candidateIn = benchPlayers
        .filter(p => ['ST', 'CF', 'LW', 'RW', 'CAM'].includes(p.primaryPosition))
        .sort((a, b) => b.overallRating - a.overallRating)[0];

      if (candidatesOut.length > 0 && candidateIn) {
        const playerOut = candidatesOut[0];
        const newTactics = TacticalEngine.adaptTacticsInMatch(currentTactics, scoreDiff, minute, profile);
        return {
          shouldSubstitute: true,
          playerOut,
          playerIn: candidateIn,
          reason: `Attacking substitution chasing match: ${candidateIn.name} on for ${playerOut.name}`,
          tacticalAdjustment: newTactics,
        };
      }
    }

    // 6. Scenario E: Protecting a lead (minute >= 70)
    if (isLeading && minute >= 70) {
      // Sub off tired attacker/winger for defensive reinforcer
      const candidatesOut = eligibleActives
        .filter(p => ['LW', 'RW', 'ST', 'CAM'].includes(p.primaryPosition))
        .sort((a, b) => a.condition - b.condition);

      const candidateIn = benchPlayers
        .filter(p => ['DM', 'CB', 'CM', 'LB', 'RB'].includes(p.primaryPosition))
        .sort((a, b) => b.overallRating - a.overallRating)[0];

      if (candidatesOut.length > 0 && candidateIn) {
        const playerOut = candidatesOut[0];
        const newTactics = TacticalEngine.adaptTacticsInMatch(currentTactics, scoreDiff, minute, profile);
        return {
          shouldSubstitute: true,
          playerOut,
          playerIn: candidateIn,
          reason: `Defensive substitution protecting ${scoreFor}-${scoreAgainst} lead: ${candidateIn.name} on for ${playerOut.name}`,
          tacticalAdjustment: newTactics,
        };
      }
    }

    // 7. Scenario F: General fatigue rotation in late match (minute >= 72)
    if (minute >= 72) {
      const candidatesOut = eligibleActives
        .filter(p => p.primaryPosition !== 'GK' && p.condition < 76)
        .sort((a, b) => a.condition - b.condition);

      if (candidatesOut.length > 0) {
        const playerOut = candidatesOut[0];
        const bestSub = this.findBestBenchReplacement(benchPlayers, playerOut);
        if (bestSub) {
          return {
            shouldSubstitute: true,
            playerOut,
            playerIn: bestSub,
            reason: `Late match stamina refresh: ${bestSub.name} on for ${playerOut.name}`,
          };
        }
      }
    }

    return { shouldSubstitute: false };
  }

  private static findBestBenchReplacement(bench: SimPlayer[], playerOut: SimPlayer): SimPlayer | undefined {
    if (bench.length === 0) return undefined;

    let bestSub: SimPlayer | undefined;
    let highestScore = -Infinity;

    for (const sub of bench) {
      // Disallow GK replacing outfield or outfield replacing GK
      if (playerOut.primaryPosition === 'GK' && sub.primaryPosition !== 'GK') continue;
      if (playerOut.primaryPosition !== 'GK' && sub.primaryPosition === 'GK') continue;

      const suitability = SquadSelector.getPositionSuitability(sub, playerOut.primaryPosition);
      const score = sub.overallRating * suitability * (sub.condition / 100);

      if (score > highestScore) {
        highestScore = score;
        bestSub = sub;
      }
    }

    return bestSub;
  }
}
