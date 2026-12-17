import { TacticalSetup } from '../types/index.js';
import {
  DefensiveLine,
  Formation,
  ManagerProfile,
  Mentality,
  PassingStyle,
  PressingIntensity,
  TacticalDecisionContext,
  Tempo,
  Width,
} from './manager-types.js';

export class TacticalEngine {
  /**
   * Generates a coherent TacticalSetup for a match based on the manager's profile,
   * chosen formation, and pre-match context (opponent strength, home/away, competition priority).
   */
  public static decideTactics(
    profile: ManagerProfile,
    formation: Formation,
    context?: TacticalDecisionContext
  ): TacticalSetup {
    // 1. Base values from manager profile
    let mentality: Mentality = profile.attackingMentality;
    let pressingIntensity: PressingIntensity = profile.pressingIntensity;
    let defensiveLine: DefensiveLine = profile.defensiveLinePreference;
    let tempo: Tempo = profile.preferredPlayingStyle.tempo;
    let passingStyle: PassingStyle = profile.preferredPlayingStyle.passingStyle;
    let width: Width = profile.preferredPlayingStyle.width;
    let counterAttack = profile.tacticalPhilosophy === 'DIRECT_COUNTER' || profile.tacticalPhilosophy === 'PARK_THE_BUS';

    // 2. Adjust for Home vs Away and Opponent Quality
    if (context) {
      const ownRep = context.ownReputation ?? 75;
      const oppRep = context.opponentReputation ?? 75;
      const repDiff = ownRep - oppRep; // Positive means favorite, negative means underdog

      if (!context.isHome) {
        // Away match adjustments
        if (repDiff < -10) {
          // Significant underdog away: tighten defense and play on break
          mentality = this.stepMentality(mentality, -1);
          defensiveLine = 'DEEP';
          pressingIntensity = 'LOW';
          counterAttack = true;
          passingStyle = 'DIRECT';
        } else if (repDiff < 0) {
          // Slight underdog away
          mentality = this.stepMentality(mentality, -1);
        }
      } else {
        // Home match adjustments
        if (repDiff > 10) {
          // Heavy favorite at home: attack and dominate
          mentality = this.stepMentality(mentality, 1);
          if (pressingIntensity === 'LOW') pressingIntensity = 'BALANCED';
        }
      }

      // 3. Countering opponent formations
      if (context.opponentFormation === '3-5-2') {
        // Exploit wide flanks vs 3-man defenses
        width = 'WIDE';
      } else if (context.opponentFormation === '5-3-2') {
        // Break down packed buses with patience and tempo control
        tempo = 'SLOW';
        passingStyle = 'SHORT';
      }
    }

    return {
      formation,
      mentality,
      tempo,
      pressingIntensity,
      defensiveLine,
      width,
      passingStyle,
      counterAttack,
      defensiveTransition: pressingIntensity === 'HIGH' ? 'COUNTER_PRESS' : 'REGROUP',
      buildUp: passingStyle === 'SHORT' ? 'PATIENT' : 'FAST_TRANSITION',
    };
  }

  /**
   * Dynamically adjusts tactical setup during a match based on current state (minute, scoreline, red cards).
   */
  public static adaptTacticsInMatch(
    currentTactics: TacticalSetup,
    scoreDiff: number, // positive = leading, negative = trailing
    minute: number,
    profile: ManagerProfile,
    hasRedCard: boolean = false
  ): TacticalSetup {
    let newMentality = currentTactics.mentality;
    let newTempo = currentTactics.tempo;
    let newPressing = currentTactics.pressingIntensity;
    let newDefLine = currentTactics.defensiveLine ?? 'BALANCED';

    if (hasRedCard) {
      // Down to 10 men: prioritize defensive solidity and counter
      newMentality = 'DEFENSIVE';
      newDefLine = 'DEEP';
      newPressing = 'LOW';
      return {
        ...currentTactics,
        mentality: newMentality,
        pressingIntensity: newPressing,
        defensiveLine: newDefLine,
        counterAttack: true,
      };
    }

    if (scoreDiff < 0) {
      // Trailing in the match
      if (minute >= 75) {
        // Late in match trailing: High risk chase
        newMentality = profile.riskTolerance >= 50 ? 'VERY_ATTACKING' : 'ATTACKING';
        newTempo = 'FAST';
        newPressing = 'HIGH';
        newDefLine = 'HIGH';
      } else if (minute >= 60) {
        newMentality = 'ATTACKING';
        newTempo = 'FAST';
        newPressing = 'HIGH';
      }
    } else if (scoreDiff > 0) {
      // Leading in the match
      if (minute >= 75) {
        // Late in match protecting lead: Compact and slow tempo
        newMentality = profile.defensiveMentality === 'VERY_DEFENSIVE' ? 'VERY_DEFENSIVE' : 'DEFENSIVE';
        newTempo = 'SLOW';
        newPressing = 'BALANCED';
        newDefLine = 'DEEP';
      } else if (minute >= 60 && scoreDiff >= 2) {
        // Comfortable 2+ goal lead
        newMentality = 'DEFENSIVE';
        newTempo = 'SLOW';
      }
    }

    return {
      ...currentTactics,
      mentality: newMentality,
      tempo: newTempo,
      pressingIntensity: newPressing,
      defensiveLine: newDefLine,
    };
  }

  private static stepMentality(current: Mentality, delta: number): Mentality {
    const scale: Mentality[] = ['VERY_DEFENSIVE', 'DEFENSIVE', 'BALANCED', 'ATTACKING', 'VERY_ATTACKING'];
    const idx = scale.indexOf(current);
    if (idx === -1) return current;
    const nextIdx = Math.max(0, Math.min(scale.length - 1, idx + delta));
    return scale[nextIdx];
  }
}
