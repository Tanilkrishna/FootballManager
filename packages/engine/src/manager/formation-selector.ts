import { SimPlayer } from '../types/index.js';
import { Formation, ManagerProfile, TacticalDecisionContext } from './manager-types.js';
import { SquadSelector } from './squad-selector.js';
import { isPlayerSuspendedInCompetition } from '../world/state-normalizer.js';

export class FormationSelector {
  public static readonly ALL_FORMATIONS: Formation[] = ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2'];

  /**
   * Selects the optimal formation considering manager philosophy, squad composition, and opponent context.
   */
  public static selectOptimalFormation(
    squad: SimPlayer[],
    profile: ManagerProfile,
    context?: TacticalDecisionContext
  ): { formation: Formation; score: number; reason: string } {
    // 1. Filter available players
    const availablePlayers = squad.filter(
      p =>
        !p.isInjured &&
        (!p.injuryWeeksRemaining || p.injuryWeeksRemaining === 0) &&
        (!p.injuryDaysRemaining || p.injuryDaysRemaining === 0) &&
        !isPlayerSuspendedInCompetition(p, context?.competitionId).suspended
    );

    // Count available players by position
    const cbs = availablePlayers.filter(p => p.primaryPosition === 'CB');
    const wingers = availablePlayers.filter(p => ['LW', 'RW', 'LM', 'RM'].includes(p.primaryPosition));
    const strikers = availablePlayers.filter(p => ['ST', 'CF'].includes(p.primaryPosition));
    const centralMids = availablePlayers.filter(p => ['CM', 'DM', 'CAM'].includes(p.primaryPosition));

    let bestFormation: Formation = profile.preferredFormations[0] || '4-3-3';
    let highestScore = -Infinity;
    let decisionReason = '';

    for (const formation of this.ALL_FORMATIONS) {
      let score = 50;
      const notes: string[] = [];

      // 1. Manager preference bonus
      if (profile.preferredFormations.includes(formation)) {
        const prefIdx = profile.preferredFormations.indexOf(formation);
        const bonus = 25 - prefIdx * 5;
        score += bonus;
        notes.push(`manager preferred (+${bonus})`);
      }

      // 2. Squad composition viability checks
      if (formation === '3-5-2' || formation === '5-3-2') {
        if (cbs.length < 3) {
          score -= 40; // Severe deficiency in center-backs
          notes.push('lack of 3 CBs (-40)');
        } else {
          score += 10;
        }
      }

      if (formation === '4-3-3') {
        if (wingers.length >= 2) {
          score += 15;
          notes.push('good winger depth (+15)');
        } else {
          score -= 20;
          notes.push('insufficient wingers (-20)');
        }
      }

      if (formation === '4-4-2' || formation === '3-5-2' || formation === '5-3-2') {
        if (strikers.length >= 2) {
          score += 12;
          notes.push('two natural strikers available (+12)');
        } else {
          score -= 15;
          notes.push('only 1 striker available (-15)');
        }
      }

      if (formation === '4-2-3-1') {
        if (centralMids.length >= 4) {
          score += 12;
          notes.push('rich central midfield depth (+12)');
        }
      }

      // 3. Squad overall slot quality fit
      const slots = SquadSelector.getFormationSlots(formation);
      let slotFitSum = 0;
      for (const slot of slots) {
        let bestSlotFit = 0;
        for (const p of availablePlayers) {
          const suit = SquadSelector.getPositionSuitability(p, slot.position);
          if (suit > bestSlotFit) bestSlotFit = suit;
        }
        slotFitSum += bestSlotFit;
      }
      const avgFit = slotFitSum / slots.length;
      score += Math.round(avgFit * 20); // 0 to 20 points

      // 4. Opponent & Context match-up
      if (context) {
        // Away match against a stronger opponent: favor compact backline
        const opponentIsStronger = (context.opponentReputation ?? 70) > (context.ownReputation ?? 75);
        if (!context.isHome && opponentIsStronger) {
          if (formation === '5-3-2' || formation === '4-2-3-1') {
            score += 15;
            notes.push('tactical compactness away vs strong opponent (+15)');
          } else if (formation === '3-5-2') {
            score -= 10;
          }
        }

        // Home match against weaker opponent: favor attacking formations
        if (context.isHome && !opponentIsStronger) {
          if (formation === '4-3-3' || formation === '4-4-2') {
            score += 10;
            notes.push('proactive home attacking setup (+10)');
          }
        }

        // Countering opponent formation
        if (context.opponentFormation === '3-5-2' && formation === '4-3-3') {
          score += 10; // Exploit space behind opponent wingbacks
          notes.push('exploiting wide channels vs 3-5-2 (+10)');
        }
      }

      if (score > highestScore) {
        highestScore = score;
        bestFormation = formation;
        decisionReason = notes.join(', ');
      }
    }

    return {
      formation: bestFormation,
      score: highestScore,
      reason: decisionReason,
    };
  }
}
