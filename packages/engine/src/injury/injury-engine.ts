import { GranularActiveInjury, SimPlayer } from '../types/index.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import { INJURY_CATALOG, DEFAULT_INJURY_TYPE } from './injury-catalog.js';
import {
  GenerateInjuryOptions,
  InjuryHealingAdvanceResult,
  InjurySeverity,
  InjuryTypeDefinition,
} from './types.js';

export class InjuryEngine {
  /**
   * Generates a deterministic, granular active injury for a player.
   * Mutates the player in-place and returns the created GranularActiveInjury.
   */
  public static generateMatchInjury(
    player: SimPlayer,
    options: GenerateInjuryOptions = {}
  ): GranularActiveInjury {
    const seed = options.seed ?? 42;
    const minute = options.eventMinute ?? 45;
    const charCode = (player.id && player.id.charCodeAt(0)) || 65;
    const prng = new DeterministicPRNG(seed + minute * 109 + charCode * 17);

    // 1. Determine Severity
    let severity: InjurySeverity;
    if (options.forcedSeverity) {
      severity = options.forcedSeverity;
    } else {
      const proneness = player.attributes?.injuryProneness ?? 20;
      const condition = player.condition ?? 100;
      const fatigue = player.cumulativeFatigue ?? 0;

      // Higher proneness, lower condition, and higher fatigue increase moderate & severe likelihood
      const severeChance = Math.min(0.25, 0.08 + (proneness - 20) * 0.002 + (fatigue > 50 ? 0.05 : 0) + (condition < 65 ? 0.05 : 0));
      const moderateChance = Math.min(0.50, 0.27 + (proneness - 20) * 0.003 + (fatigue > 40 ? 0.06 : 0) + (condition < 70 ? 0.06 : 0));

      const roll = prng.next();
      if (roll < severeChance) {
        severity = 'SEVERE';
      } else if (roll < severeChance + moderateChance) {
        severity = 'MODERATE';
      } else {
        severity = 'MINOR';
      }
    }

    // 2. Select Injury Type
    let injuryDef: InjuryTypeDefinition;
    if (options.forcedType && INJURY_CATALOG[options.forcedType]) {
      injuryDef = INJURY_CATALOG[options.forcedType];
    } else {
      // Weight muscle strains slightly higher
      const muscleKeys = ['HAMSTRING_STRAIN', 'CALF_STRAIN', 'GROIN_STRAIN', 'THIGH_STRAIN'];
      const jointKeys = ['ANKLE_SPRAIN', 'KNEE_LIGAMENT_SPRAIN'];
      const otherKeys = ['DEAD_LEG', 'CONCUSSION', 'FOOT_FRACTURE'];

      const categoryRoll = prng.next();
      let chosenKey: string;
      if (categoryRoll < 0.55) {
        chosenKey = muscleKeys[prng.nextInt(0, muscleKeys.length - 1)] || 'HAMSTRING_STRAIN';
      } else if (categoryRoll < 0.85) {
        chosenKey = jointKeys[prng.nextInt(0, jointKeys.length - 1)] || 'ANKLE_SPRAIN';
      } else {
        chosenKey = otherKeys[prng.nextInt(0, otherKeys.length - 1)] || 'DEAD_LEG';
      }
      injuryDef = INJURY_CATALOG[chosenKey] || DEFAULT_INJURY_TYPE;
    }

    // 3. Calculate Recovery Days
    const minD = injuryDef.minDays[severity];
    const maxD = injuryDef.maxDays[severity];
    const baseDays = prng.nextInt(minD, maxD);

    // Natural fitness modifier: NF 85 -> -12% duration; NF 35 -> +12% duration
    const nf = player.attributes?.naturalFitness ?? 50;
    const fitnessFactor = Math.max(0.85, Math.min(1.15, 1.0 - (nf - 50) * 0.004));

    // Age modifier: Young players (<=21) heal 10% faster; older players (>=32) heal 10% slower
    const age = player.age ?? 25;
    let ageFactor = 1.0;
    if (age <= 21) {
      ageFactor = 0.90;
    } else if (age >= 32) {
      ageFactor = 1.10;
    }

    const totalDays = Math.max(minD, Math.round(baseDays * fitnessFactor * ageFactor));

    // Format human-readable description
    const weeksLabel = Math.ceil(totalDays / 7);
    const durationLabel = totalDays < 7 ? `${totalDays} days` : `${weeksLabel} ${weeksLabel === 1 ? 'week' : 'weeks'}`;
    const severityLabel = severity.charAt(0) + severity.slice(1).toLowerCase();
    const description = `${injuryDef.name} (${severityLabel} - ${durationLabel})`;

    const occurredDate = options.matchDate && /^\d{4}-\d{2}-\d{2}$/.test(options.matchDate)
      ? options.matchDate
      : new Date().toISOString().split('T')[0];

    const originEventId = options.originEventId || `ev_${minute}_${prng.nextInt(1000, 9999)}`;
    const id = `inj_${player.id}_${occurredDate}_${injuryDef.type.toLowerCase()}`;

    const granularInjury: GranularActiveInjury = {
      id,
      isLegacyUnclassified: false,
      isQuarantined: false,
      originEventId,
      type: injuryDef.type,
      severity,
      status: 'TREATMENT',
      daysRemaining: totalDays,
      totalDays,
      description,
      occurredDate,
    };

    // Synchronize player state atomically
    player.activeInjury = granularInjury;
    player.isInjured = true;
    player.injuryDaysRemaining = totalDays;
    player.injuryWeeksRemaining = Math.max(1, Math.ceil(totalDays / 7));
    player.injuryDescription = description;

    // Acute condition drop on injury
    if (typeof player.condition === 'number') {
      player.condition = Math.min(player.condition, 45);
    }

    return granularInjury;
  }

  /**
   * Advances injury healing for a player across simulated calendar rest days.
   * Decrements daysRemaining, handles TREATMENT -> LIGHT_TRAINING transitions,
   * and clears injury upon full recovery (daysRemaining <= 0).
   */
  public static advanceDay(
    player: SimPlayer,
    days: number = 1
  ): InjuryHealingAdvanceResult {
    const effectiveDays = Math.max(0, days);

    // 1. Player has Granular Active Injury
    if (player.activeInjury) {
      const injury = player.activeInjury;

      // Quarantined records require manual review; do not auto-heal
      if (injury.isQuarantined) {
        return {
          playerId: player.id,
          previousDaysRemaining: null,
          newDaysRemaining: null,
          daysHealed: 0,
          previousStatus: injury.status,
          newStatus: injury.status,
          isHealed: false,
          activeInjury: null,
        };
      }

      // Legacy Unclassified Active Injury
      if (injury.isLegacyUnclassified) {
        const prevDays = injury.daysRemaining;
        if (prevDays === null) {
          return {
            playerId: player.id,
            previousDaysRemaining: null,
            newDaysRemaining: null,
            daysHealed: 0,
            previousStatus: 'TREATMENT',
            newStatus: 'TREATMENT',
            isHealed: false,
            activeInjury: null,
          };
        }

        const newDays = Math.max(0, prevDays - effectiveDays);
        if (newDays <= 0) {
          player.activeInjury = null;
          player.isInjured = false;
          player.injuryDaysRemaining = 0;
          player.injuryWeeksRemaining = 0;
          player.injuryDescription = undefined;
          return {
            playerId: player.id,
            previousDaysRemaining: prevDays,
            newDaysRemaining: 0,
            daysHealed: prevDays,
            previousStatus: 'TREATMENT',
            newStatus: null,
            isHealed: true,
            activeInjury: null,
          };
        }

        player.activeInjury = {
          ...injury,
          daysRemaining: newDays,
        };
        player.injuryDaysRemaining = newDays;
        player.injuryWeeksRemaining = Math.max(1, Math.ceil(newDays / 7));

        return {
          playerId: player.id,
          previousDaysRemaining: prevDays,
          newDaysRemaining: newDays,
          daysHealed: prevDays - newDays,
          previousStatus: 'TREATMENT',
          newStatus: 'TREATMENT',
          isHealed: false,
          activeInjury: null,
        };
      }

      // Granular Active Injury
      const prevDays = injury.daysRemaining;
      const prevStatus = injury.status;
      const totalDays = injury.totalDays;
      const def = INJURY_CATALOG[injury.type] || DEFAULT_INJURY_TYPE;

      const newDays = Math.max(0, prevDays - effectiveDays);

      if (newDays <= 0) {
        // Full Recovery: Clear injury state
        player.activeInjury = null;
        player.isInjured = false;
        player.injuryDaysRemaining = 0;
        player.injuryWeeksRemaining = 0;
        player.injuryDescription = undefined;

        return {
          playerId: player.id,
          previousDaysRemaining: prevDays,
          newDaysRemaining: 0,
          daysHealed: prevDays,
          previousStatus: prevStatus,
          newStatus: null,
          isHealed: true,
          activeInjury: null,
        };
      }

      // Check transition to LIGHT_TRAINING during final recovery phase
      const lightTrainingThreshold = Math.ceil(totalDays * def.lightTrainingRatio);
      const newStatus = newDays <= lightTrainingThreshold && totalDays >= 7
        ? 'LIGHT_TRAINING'
        : 'TREATMENT';

      const updatedInjury: GranularActiveInjury = {
        ...injury,
        daysRemaining: newDays,
        status: newStatus,
      };

      player.activeInjury = updatedInjury;
      player.injuryDaysRemaining = newDays;
      player.injuryWeeksRemaining = Math.max(1, Math.ceil(newDays / 7));

      return {
        playerId: player.id,
        previousDaysRemaining: prevDays,
        newDaysRemaining: newDays,
        daysHealed: prevDays - newDays,
        previousStatus: prevStatus,
        newStatus,
        isHealed: false,
        activeInjury: updatedInjury,
      };
    }

    // 2. Unmigrated Legacy Record (activeInjury undefined, isInjured true)
    if (player.isInjured) {
      const prevDays = typeof player.injuryDaysRemaining === 'number' && Number.isInteger(player.injuryDaysRemaining)
        ? player.injuryDaysRemaining
        : (typeof player.injuryWeeksRemaining === 'number' ? player.injuryWeeksRemaining * 7 : 7);

      const newDays = Math.max(0, prevDays - effectiveDays);

      if (newDays <= 0) {
        player.isInjured = false;
        player.injuryDaysRemaining = 0;
        player.injuryWeeksRemaining = 0;
        player.injuryDescription = undefined;

        return {
          playerId: player.id,
          previousDaysRemaining: prevDays,
          newDaysRemaining: 0,
          daysHealed: prevDays,
          previousStatus: 'TREATMENT',
          newStatus: null,
          isHealed: true,
          activeInjury: null,
        };
      }

      player.injuryDaysRemaining = newDays;
      player.injuryWeeksRemaining = Math.max(1, Math.ceil(newDays / 7));

      return {
        playerId: player.id,
        previousDaysRemaining: prevDays,
        newDaysRemaining: newDays,
        daysHealed: prevDays - newDays,
        previousStatus: 'TREATMENT',
        newStatus: 'TREATMENT',
        isHealed: false,
        activeInjury: null,
      };
    }

    // Uninjured player
    return {
      playerId: player.id,
      previousDaysRemaining: 0,
      newDaysRemaining: 0,
      daysHealed: 0,
      previousStatus: null,
      newStatus: null,
      isHealed: false,
      activeInjury: null,
    };
  }

  /**
   * Returns the maximum condition ceiling imposed by an ongoing injury.
   * TREATMENT: capped at 55%.
   * LIGHT_TRAINING: capped at 78% (allows building conditioning before full clearance).
   * Uninjured: 100%.
   */
  public static getConditionCeiling(player: SimPlayer): number {
    if (player.activeInjury) {
      if (player.activeInjury.isQuarantined) {
        return 50;
      }
      if (player.activeInjury.status === 'TREATMENT') {
        const def = INJURY_CATALOG[player.activeInjury.type];
        return def?.conditionCap?.TREATMENT ?? 55;
      }
      if (player.activeInjury.status === 'LIGHT_TRAINING') {
        const def = INJURY_CATALOG[player.activeInjury.type];
        return def?.conditionCap?.LIGHT_TRAINING ?? 78;
      }
    }

    if (player.isInjured) {
      return 55;
    }

    return 100;
  }

  /**
   * Evaluates injury recurrence risk multiplier.
   * If a player recently recovered, has high chronic fatigue, or is played at low condition,
   * risk of injury is substantially elevated.
   */
  public static calculateRecurrenceRiskFactor(player: SimPlayer): number {
    let factor = 1.0;

    const condition = player.condition ?? 100;
    if (condition < 65) {
      factor *= 2.2;
    } else if (condition < 75) {
      factor *= 1.5;
    }

    const fatigue = player.cumulativeFatigue ?? 0;
    if (fatigue > 60) {
      factor *= 1.8;
    } else if (fatigue > 40) {
      factor *= 1.3;
    }

    const proneness = player.attributes?.injuryProneness ?? 20;
    if (proneness > 60) {
      factor *= 1.4;
    } else if (proneness > 40) {
      factor *= 1.2;
    }

    return Math.round(factor * 100) / 100;
  }
}
