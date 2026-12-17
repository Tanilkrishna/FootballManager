import { Position, SimPlayer } from '../types/index.js';
import { Formation, ManagerProfile, SquadSelectionResult } from './manager-types.js';
import { isPlayerSuspendedInCompetition } from '../world/state-normalizer.js';
import { CompetitionConfigRegistry } from '../competition/competition-config.js';

export interface RequiredSlot {
  slotId: string;
  position: Position;
  sector: 'GK' | 'DEF' | 'MID' | 'ATT';
}

export class SquadSelector {
  /**
   * Returns required positional slots for a given formation.
   */
  public static getFormationSlots(formation: Formation): RequiredSlot[] {
    switch (formation) {
      case '4-3-3':
        return [
          { slotId: 'gk', position: 'GK', sector: 'GK' },
          { slotId: 'lb', position: 'LB', sector: 'DEF' },
          { slotId: 'cb1', position: 'CB', sector: 'DEF' },
          { slotId: 'cb2', position: 'CB', sector: 'DEF' },
          { slotId: 'rb', position: 'RB', sector: 'DEF' },
          { slotId: 'dm', position: 'DM', sector: 'MID' },
          { slotId: 'cm1', position: 'CM', sector: 'MID' },
          { slotId: 'cm2', position: 'CAM', sector: 'MID' },
          { slotId: 'lw', position: 'LW', sector: 'ATT' },
          { slotId: 'st', position: 'ST', sector: 'ATT' },
          { slotId: 'rw', position: 'RW', sector: 'ATT' },
        ];
      case '4-2-3-1':
        return [
          { slotId: 'gk', position: 'GK', sector: 'GK' },
          { slotId: 'lb', position: 'LB', sector: 'DEF' },
          { slotId: 'cb1', position: 'CB', sector: 'DEF' },
          { slotId: 'cb2', position: 'CB', sector: 'DEF' },
          { slotId: 'rb', position: 'RB', sector: 'DEF' },
          { slotId: 'dm1', position: 'DM', sector: 'MID' },
          { slotId: 'dm2', position: 'CM', sector: 'MID' },
          { slotId: 'lam', position: 'LM', sector: 'MID' },
          { slotId: 'cam', position: 'CAM', sector: 'MID' },
          { slotId: 'ram', position: 'RM', sector: 'MID' },
          { slotId: 'st', position: 'ST', sector: 'ATT' },
        ];
      case '3-5-2':
        return [
          { slotId: 'gk', position: 'GK', sector: 'GK' },
          { slotId: 'cb1', position: 'CB', sector: 'DEF' },
          { slotId: 'cb2', position: 'CB', sector: 'DEF' },
          { slotId: 'cb3', position: 'CB', sector: 'DEF' },
          { slotId: 'lwb', position: 'LWB', sector: 'MID' },
          { slotId: 'dm', position: 'DM', sector: 'MID' },
          { slotId: 'cm1', position: 'CM', sector: 'MID' },
          { slotId: 'cm2', position: 'CAM', sector: 'MID' },
          { slotId: 'rwb', position: 'RWB', sector: 'MID' },
          { slotId: 'st1', position: 'ST', sector: 'ATT' },
          { slotId: 'st2', position: 'CF', sector: 'ATT' },
        ];
      case '4-4-2':
        return [
          { slotId: 'gk', position: 'GK', sector: 'GK' },
          { slotId: 'lb', position: 'LB', sector: 'DEF' },
          { slotId: 'cb1', position: 'CB', sector: 'DEF' },
          { slotId: 'cb2', position: 'CB', sector: 'DEF' },
          { slotId: 'rb', position: 'RB', sector: 'DEF' },
          { slotId: 'lm', position: 'LM', sector: 'MID' },
          { slotId: 'cm1', position: 'CM', sector: 'MID' },
          { slotId: 'cm2', position: 'CM', sector: 'MID' },
          { slotId: 'rm', position: 'RM', sector: 'MID' },
          { slotId: 'st1', position: 'ST', sector: 'ATT' },
          { slotId: 'st2', position: 'ST', sector: 'ATT' },
        ];
      case '5-3-2':
        return [
          { slotId: 'gk', position: 'GK', sector: 'GK' },
          { slotId: 'lwb', position: 'LWB', sector: 'DEF' },
          { slotId: 'cb1', position: 'CB', sector: 'DEF' },
          { slotId: 'cb2', position: 'CB', sector: 'DEF' },
          { slotId: 'cb3', position: 'CB', sector: 'DEF' },
          { slotId: 'rwb', position: 'RWB', sector: 'DEF' },
          { slotId: 'dm', position: 'DM', sector: 'MID' },
          { slotId: 'cm1', position: 'CM', sector: 'MID' },
          { slotId: 'cm2', position: 'CM', sector: 'MID' },
          { slotId: 'st1', position: 'ST', sector: 'ATT' },
          { slotId: 'st2', position: 'ST', sector: 'ATT' },
        ];
      case '3-4-3':
        return [
          { slotId: 'gk', position: 'GK', sector: 'GK' },
          { slotId: 'cb1', position: 'CB', sector: 'DEF' },
          { slotId: 'cb2', position: 'CB', sector: 'DEF' },
          { slotId: 'cb3', position: 'CB', sector: 'DEF' },
          { slotId: 'lm', position: 'LM', sector: 'MID' },
          { slotId: 'cm1', position: 'CM', sector: 'MID' },
          { slotId: 'cm2', position: 'CM', sector: 'MID' },
          { slotId: 'rm', position: 'RM', sector: 'MID' },
          { slotId: 'lw', position: 'LW', sector: 'ATT' },
          { slotId: 'st', position: 'ST', sector: 'ATT' },
          { slotId: 'rw', position: 'RW', sector: 'ATT' },
        ];
    }
  }

  /**
   * Calculates positional suitability (0.0 to 1.0) of a player for a target position.
   */
  public static getPositionSuitability(player: SimPlayer, targetPos: Position): number {
    // 1. Natural primary position
    if (player.primaryPosition === targetPos) {
      return 1.0;
    }

    // 2. Explicit registered positions (from DB or config)
    if (player.positions && player.positions.length > 0) {
      const match = player.positions.find(p => p.position === targetPos);
      if (match) {
        return Math.max(0.5, match.proficiency / 100);
      }
    }

    // 3. Registered secondary positions
    if (player.secondaryPositions && player.secondaryPositions.includes(targetPos)) {
      return 0.85;
    }

    const prim = player.primaryPosition;

    // 4. Goalkeeper isolation: Outfield cannot play GK and vice-versa
    if (prim === 'GK' || targetPos === 'GK') {
      return 0.05;
    }

    // 5. Positional cluster affinities
    // Fullbacks and Wingbacks
    if ((prim === 'LB' && targetPos === 'LWB') || (prim === 'LWB' && targetPos === 'LB')) return 0.90;
    if ((prim === 'RB' && targetPos === 'RWB') || (prim === 'RWB' && targetPos === 'RB')) return 0.90;
    if ((prim === 'LB' && targetPos === 'RB') || (prim === 'RB' && targetPos === 'LB')) return 0.75;
    if ((prim === 'LB' || prim === 'RB') && targetPos === 'CB') return 0.65;
    if (prim === 'CB' && (targetPos === 'LB' || targetPos === 'RB')) return 0.60;

    // Center Back and Defensive Midfield
    if ((prim === 'CB' && targetPos === 'DM') || (prim === 'DM' && targetPos === 'CB')) return 0.75;

    // Midfielders
    if ((prim === 'DM' && targetPos === 'CM') || (prim === 'CM' && targetPos === 'DM')) return 0.85;
    if ((prim === 'CM' && targetPos === 'CAM') || (prim === 'CAM' && targetPos === 'CM')) return 0.85;
    if (prim === 'CM' && (targetPos === 'LM' || targetPos === 'RM')) return 0.75;
    if ((prim === 'LM' && targetPos === 'RM') || (prim === 'RM' && targetPos === 'LM')) return 0.80;

    // Wide Players (LM/LW, RM/RW)
    if ((prim === 'LM' && targetPos === 'LW') || (prim === 'LW' && targetPos === 'LM')) return 0.90;
    if ((prim === 'RM' && targetPos === 'RW') || (prim === 'RW' && targetPos === 'RM')) return 0.90;
    if ((prim === 'LW' && targetPos === 'RW') || (prim === 'RW' && targetPos === 'LW')) return 0.80;
    if ((prim === 'LW' || prim === 'RW') && targetPos === 'CAM') return 0.80;
    if (prim === 'CAM' && (targetPos === 'LW' || targetPos === 'RW')) return 0.78;

    // Forwards
    if ((prim === 'ST' && targetPos === 'CF') || (prim === 'CF' && targetPos === 'ST')) return 0.95;
    if ((prim === 'ST' || prim === 'CF') && (targetPos === 'LW' || targetPos === 'RW')) return 0.72;
    if ((prim === 'LW' || prim === 'RW') && (targetPos === 'ST' || targetPos === 'CF')) return 0.75;
    if (prim === 'CAM' && (targetPos === 'CF' || targetPos === 'ST')) return 0.72;

    // General cross-sector compatibility
    const defs: Position[] = ['CB', 'LB', 'RB', 'LWB', 'RWB'];
    const mids: Position[] = ['DM', 'CM', 'LM', 'RM', 'CAM'];
    const atts: Position[] = ['LW', 'RW', 'ST', 'CF'];

    if (defs.includes(prim) && defs.includes(targetPos)) return 0.65;
    if (mids.includes(prim) && mids.includes(targetPos)) return 0.70;
    if (atts.includes(prim) && atts.includes(targetPos)) return 0.70;

    return 0.35;
  }

  /**
   * Calculates player score for a given slot, incorporating OVR, condition, tactical fit, and youth preference.
   */
  public static calculatePlayerSlotScore(
    player: SimPlayer,
    targetSlot: RequiredSlot,
    profile: ManagerProfile
  ): number {
    const suitability = this.getPositionSuitability(player, targetSlot.position);
    if (suitability < 0.25) {
      return 5; // Heavy penalty for unviable position
    }

    // Condition scaling: < 80 condition severely lowers effective rating
    const cond = player.condition ?? 100;
    const conditionFactor = cond >= 85 ? 1.0 : Math.max(0.4, (cond / 85) ** 1.5);

    // Base skill
    const baseOvr = player.overallRating;

    // Tactical philosophy attribute synergy
    let tacticalSynergy = 1.0;
    const attrs = player.attributes;

    if (attrs) {
      switch (profile.tacticalPhilosophy) {
        case 'GEGENPRESS': {
          const pressRating =
            (attrs.stamina * 0.3 +
              attrs.workRateAttacking * 0.25 +
              attrs.workRateDefending * 0.25 +
              attrs.acceleration * 0.2) /
            100;
          tacticalSynergy = 0.92 + pressRating * 0.16; // 0.92 to 1.08
          break;
        }
        case 'TIKI_TAKA':
        case 'POSSESSION_CONTROL': {
          const techRating =
            (attrs.shortPassing * 0.35 +
              attrs.vision * 0.25 +
              attrs.ballControl * 0.25 +
              attrs.composure * 0.15) /
            100;
          tacticalSynergy = 0.92 + techRating * 0.16;
          break;
        }
        case 'DIRECT_COUNTER': {
          const counterRating =
            (attrs.pace * 0.35 +
              attrs.acceleration * 0.3 +
              attrs.longPassing * 0.2 +
              attrs.finishing * 0.15) /
            100;
          tacticalSynergy = 0.92 + counterRating * 0.16;
          break;
        }
        case 'PARK_THE_BUS': {
          const defRating =
            (attrs.positioning * 0.3 +
              attrs.marking * 0.25 +
              attrs.standingTackle * 0.25 +
              attrs.strength * 0.2) /
            100;
          tacticalSynergy = 0.92 + defRating * 0.16;
          break;
        }
        default:
          tacticalSynergy = 1.0;
          break;
      }
    }

    // Youth bonus: High-potential youngsters get evaluated favorably if manager develops youth
    let youthBonus = 0;
    const potDiff = player.potentialRating - player.overallRating;
    if (profile.youthDevelopmentPreference > 55 && potDiff >= 6) {
      youthBonus = (profile.youthDevelopmentPreference / 100) * (potDiff * 0.4);
    }

    const effectiveScore = (baseOvr * suitability * conditionFactor * tacticalSynergy) + youthBonus;
    return effectiveScore;
  }

  /**
   * Selects valid starting XI and eligible substitutes from the squad.
   * Completely excludes injured and suspended players.
   */
  public static selectSquad(
    squad: SimPlayer[],
    formation: Formation,
    profile: ManagerProfile,
    restedPlayerIds: string[] = [],
    targetCompetitionId?: string
  ): SquadSelectionResult {
    const slots = this.getFormationSlots(formation);
    const selectedStarters: SimPlayer[] = [];
    const selectedStarterIds = new Set<string>();
    const explanation: Record<string, string> = {};

    const excludedInjured: string[] = [];
    const excludedSuspended: string[] = [];
    const rotationRested: string[] = [];

    // 1. Filter eligible players
    const availablePlayers = squad.filter(player => {
      if (
        player.isInjured ||
        (player.injuryWeeksRemaining && player.injuryWeeksRemaining > 0) ||
        (player.injuryDaysRemaining && player.injuryDaysRemaining > 0)
      ) {
        excludedInjured.push(player.id);
        explanation[player.id] = `Excluded: Injured (${player.injuryDescription || 'Medical treatment'})`;
        return false;
      }

      const suspCheck = isPlayerSuspendedInCompetition(player, targetCompetitionId);
      if (suspCheck.suspended) {
        excludedSuspended.push(player.id);
        explanation[player.id] = `Excluded: ${suspCheck.reason || 'Suspended'}`;
        return false;
      }

      if (restedPlayerIds.includes(player.id)) {
        rotationRested.push(player.id);
        explanation[player.id] = 'Excluded: Rested by rotation policy';
        return false;
      }

      return true;
    });

    // 2. Step 1: Assign Goalkeeper first (essential football constraint)
    const gkSlot = slots.find(s => s.position === 'GK')!;
    const availableGKs = availablePlayers
      .filter(p => p.primaryPosition === 'GK')
      .sort((a, b) => {
        const scoreA = this.calculatePlayerSlotScore(a, gkSlot, profile);
        const scoreB = this.calculatePlayerSlotScore(b, gkSlot, profile);
        return scoreB - scoreA;
      });

    let chosenGK: SimPlayer;
    if (availableGKs.length > 0) {
      chosenGK = availableGKs[0];
    } else {
      // Emergency: Any remaining available player
      chosenGK = availablePlayers[0];
    }

    if (chosenGK) {
      selectedStarters.push(chosenGK);
      selectedStarterIds.add(chosenGK.id);
      explanation[chosenGK.id] = `Selected GK: ${chosenGK.name} (${chosenGK.overallRating} OVR, ${chosenGK.condition}% fitness)`;
    }

    // 3. Step 2: Assign Outfield slots (10 slots)
    const outfieldSlots = slots.filter(s => s.slotId !== 'gk');

    for (const slot of outfieldSlots) {
      // Find candidate players not yet selected
      const candidates = availablePlayers.filter(p => !selectedStarterIds.has(p.id) && p.primaryPosition !== 'GK');

      // Rank candidates for this specific slot
      candidates.sort((a, b) => {
        const scoreA = this.calculatePlayerSlotScore(a, slot, profile);
        const scoreB = this.calculatePlayerSlotScore(b, slot, profile);
        return scoreB - scoreA;
      });

      if (candidates.length > 0) {
        const chosen = candidates[0];
        selectedStarters.push(chosen);
        selectedStarterIds.add(chosen.id);

        const suit = Math.round(this.getPositionSuitability(chosen, slot.position) * 100);
        explanation[chosen.id] = `Selected ${slot.position}: ${chosen.name} (${chosen.overallRating} OVR, ${chosen.primaryPosition}, ${suit}% suitability, ${chosen.condition}% fitness)`;
      } else {
        // Fallback if squad is smaller than 11
        const remainingAny = availablePlayers.find(p => !selectedStarterIds.has(p.id));
        if (remainingAny) {
          selectedStarters.push(remainingAny);
          selectedStarterIds.add(remainingAny.id);
          explanation[remainingAny.id] = `Selected emergency ${slot.position}: ${remainingAny.name}`;
        }
      }
    }

    // 4. Step 3: Bench selection (up to 7 eligible substitutes, distinct from starters)
    const benchCandidates = availablePlayers.filter(p => !selectedStarterIds.has(p.id));
    const substitutes: SimPlayer[] = [];

    // Prioritize 1 backup GK if present
    const backupGK = benchCandidates.find(p => p.primaryPosition === 'GK');
    if (backupGK) {
      substitutes.push(backupGK);
      explanation[backupGK.id] = `Selected Substitute (Backup GK): ${backupGK.name}`;
    }

    // Outfield substitutes sorted by overall quality & condition
    const outfieldBench = benchCandidates
      .filter(p => p.primaryPosition !== 'GK')
      .sort((a, b) => {
        const valA = a.overallRating * (a.condition / 100);
        const valB = b.overallRating * (b.condition / 100);
        return valB - valA;
      });

    const maxBench = targetCompetitionId
      ? CompetitionConfigRegistry.getConfig(targetCompetitionId)?.maxBenchSubstitutes ?? 7
      : 7;
    for (const sub of outfieldBench) {
      if (substitutes.length >= maxBench) break;
      substitutes.push(sub);
      explanation[sub.id] = `Selected Substitute: ${sub.name} (${sub.primaryPosition}, ${sub.overallRating} OVR)`;
    }

    return {
      starters: selectedStarters,
      substitutes,
      formation,
      selectionExplanation: explanation,
      excludedInjured,
      excludedSuspended,
      rotationRested,
    };
  }
}
