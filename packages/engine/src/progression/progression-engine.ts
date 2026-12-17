import { PlayerAttributes, Position, SimPlayer } from '../types/index.js';
import { PlayerMatchPerformance } from '../match/match-types.js';
import { POSITIONAL_WEIGHTS, calculateOvr } from '../rating/ovr-calculator.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import { PlayerValuationEngine } from '../transfer/player-valuation.js';
import { PersonalityEngine } from '../personality/personality-engine.js';
import {
  AgeDevelopmentPhase,
  AttributeProgressionDelta,
  MatchProgressionOptions,
  PlayerProgressionResult,
  ProgressionConfig,
} from './types.js';

export const DEFAULT_PROGRESSION_CONFIG: ProgressionConfig = {
  baseMatchXp: 25,
  xpPerAttributePoint: 100,
  ageBracketMultipliers: {
    DEVELOPMENT: 1.5, // Age <= 21
    MATURING: 1.1,    // Age 22 - 25
    PEAK: 0.5,        // Age 26 - 29
    VETERAN: 0.1,     // Age 30 - 33
    DECLINE: 0.0,     // Age 34+
  },
  minAttributeValue: 1,
  maxAttributeValue: 99,
};

export class PlayerProgressionEngine {
  public static readonly CONFIG = DEFAULT_PROGRESSION_CONFIG;

  /**
   * Identifies the developmental phase of a player based on integer age.
   */
  public static getAgePhase(age: number): AgeDevelopmentPhase {
    if (age <= 21) return 'DEVELOPMENT';
    if (age <= 25) return 'MATURING';
    if (age <= 29) return 'PEAK';
    if (age <= 33) return 'VETERAN';
    return 'DECLINE';
  }

  /**
   * Calculates the age development factor.
   * Younger players develop significantly faster; older players taper to zero development.
   */
  public static calculateAgeMultiplier(age: number): number {
    if (age <= 18) return 1.8;
    if (age <= 21) return 1.5;
    if (age <= 23) return 1.25;
    if (age <= 25) return 1.0;
    if (age <= 27) return 0.65;
    if (age <= 29) return 0.45;
    if (age <= 31) return 0.15;
    if (age <= 33) return 0.05;
    return 0.0;
  }

  /**
   * Calculates the asymptotic potential damping multiplier.
   * If current OVR has reached or exceeded potential, multiplier is strictly 0.
   * As headroom closes, progression rate dampens smoothly.
   */
  public static calculatePotentialHeadroomMultiplier(currentOvr: number, potential: number): number {
    const headroom = potential - currentOvr;
    if (headroom <= 0) return 0.0;
    if (headroom <= 2) return 0.15;
    if (headroom <= 5) return 0.4;
    if (headroom <= 8) return 0.7;
    if (headroom <= 12) return 0.9;
    return 1.0;
  }

  /**
   * Calculates the performance multiplier from match minutes and match rating.
   */
  public static calculatePerformanceMultiplier(minutesPlayed: number, rating: number): number {
    if (minutesPlayed <= 0) return 0.0;

    // Minutes factor: scaled linearly up to 90 minutes
    const minutesFactor = Math.min(1.0, Math.max(0.0, minutesPlayed / 90));

    // Match rating factor (standard baseline ~6.0)
    let ratingFactor = 1.0;
    if (rating < 5.5) {
      ratingFactor = 0.4;
    } else if (rating < 6.5) {
      ratingFactor = 0.7 + (rating - 5.5) * 0.3; // 0.7 to 1.0
    } else if (rating < 7.5) {
      ratingFactor = 1.0 + (rating - 6.5) * 0.35; // 1.0 to 1.35
    } else if (rating < 8.5) {
      ratingFactor = 1.35 + (rating - 7.5) * 0.45; // 1.35 to 1.80
    } else {
      ratingFactor = 1.80 + Math.min(1.0, rating - 8.5) * 0.5; // 1.80 to 2.30
    }

    return minutesFactor * ratingFactor;
  }

  /**
   * Resolves effective integer age for a player from dateOfBirth or fallback player.age.
   */
  public static resolvePlayerAge(player: SimPlayer, referenceDate: string = '2024-07-01'): number {
    const calculated = PlayerValuationEngine.calculatePlayerAge(player, referenceDate);
    if (typeof calculated === 'number') {
      return calculated;
    }
    if (typeof player.age === 'number' && Number.isFinite(player.age) && player.age > 0) {
      return Math.floor(player.age);
    }
    return 24; // Sensible default if DOB and age are completely unspecified
  }

  /**
   * Calculates match XP earned by a player.
   */
  public static calculateMatchXp(
    minutesPlayed: number,
    rating: number,
    age: number,
    currentOvr: number,
    potential: number
  ): number {
    if (minutesPlayed <= 0) return 0;

    const perfMul = this.calculatePerformanceMultiplier(minutesPlayed, rating);
    const ageMul = this.calculateAgeMultiplier(age);
    const potMul = this.calculatePotentialHeadroomMultiplier(currentOvr, potential);

    const rawXp = this.CONFIG.baseMatchXp * perfMul * ageMul * potMul;
    return Math.round(rawXp * 100) / 100;
  }

  /**
   * Applies match progression to a player based on match performance.
   * Mutates player in-place and returns a structured progression result.
   */
  public static applyMatchProgression(
    player: SimPlayer,
    performance: PlayerMatchPerformance,
    options: MatchProgressionOptions = {}
  ): PlayerProgressionResult {
    const age = this.resolvePlayerAge(player, options.referenceDate || options.matchDate);
    const phase = this.getAgePhase(age);
    const initialOvr = player.overallRating;
    const potential = player.potentialRating;

    // 1. Calculate earned match XP (modulated deterministically by personality training influence)
    const rawEarnedXp = this.calculateMatchXp(
      performance.minutesPlayed,
      performance.rating,
      age,
      initialOvr,
      potential
    );
    const personalityMod = PersonalityEngine.calculateTrainingInfluence(player.personality);
    const earnedXp = Math.round(rawEarnedXp * personalityMod * 100) / 100;

    // 2. Accumulate XP in player's XP bank
    let currentBank = typeof player.progressionXp === 'number' && Number.isFinite(player.progressionXp)
      ? player.progressionXp
      : 0;
    currentBank += earnedXp;

    const attributeDeltas: AttributeProgressionDelta[] = [];
    let cappedByPotential = false;

    // 3. Process integer attribute advancements when XP crosses threshold
    const xpThreshold = this.CONFIG.xpPerAttributePoint;
    if (currentBank >= xpThreshold) {
      const prngSeed = (options.seed ?? 42) + (performance.minutesPlayed * 31) + Math.round(performance.rating * 10);
      const prng = new DeterministicPRNG(prngSeed);

      while (currentBank >= xpThreshold) {
        // Check potential ceiling before upgrading
        const currentCalculatedOvr = calculateOvr(player.attributes, player.primaryPosition);
        if (currentCalculatedOvr >= potential) {
          cappedByPotential = true;
          // Bleed off excess XP if player is hard-capped
          currentBank = Math.min(currentBank, xpThreshold - 1);
          break;
        }

        // Pick positionally relevant attribute to increment
        const targetAttr = this.selectTargetAttributeForProgression(
          player.primaryPosition,
          player.attributes,
          prng
        );

        if (!targetAttr) {
          // All relevant attributes are already at 99
          break;
        }

        const prevVal = player.attributes[targetAttr] ?? 50;
        if (prevVal >= this.CONFIG.maxAttributeValue) {
          break;
        }

        const newVal = Math.min(this.CONFIG.maxAttributeValue, prevVal + 1);
        (player.attributes as any)[targetAttr] = newVal;
        currentBank -= xpThreshold;

        // Verify that this increment doesn't push calculated OVR beyond potential
        const checkOvr = calculateOvr(player.attributes, player.primaryPosition);
        if (checkOvr > potential) {
          // Revert increment to strictly preserve OVR <= potential invariant
          (player.attributes as any)[targetAttr] = prevVal;
          currentBank = Math.min(currentBank, xpThreshold - 1);
          cappedByPotential = true;
          break;
        }

        attributeDeltas.push({
          attribute: targetAttr,
          previousValue: prevVal,
          newValue: newVal,
          delta: 1,
        });
      }
    }

    // Update stored XP bank
    player.progressionXp = Math.max(0, Math.round(currentBank * 100) / 100);

    // 4. Update overallRating only when attributes changed
    if (attributeDeltas.length > 0) {
      const finalOvr = calculateOvr(player.attributes, player.primaryPosition);
      player.overallRating = Math.min(potential, finalOvr);
    }

    return {
      playerId: player.id,
      primaryPosition: player.primaryPosition,
      age,
      phase,
      earnedXp,
      attributeDeltas,
      previousOvr: initialOvr,
      newOvr: player.overallRating,
      ovrDelta: player.overallRating - initialOvr,
      potentialRating: potential,
      cappedByPotential,
    };
  }

  /**
   * Applies age-related physical attribute decline for veteran players (30+).
   * Modulated by naturalFitness (high naturalFitness mitigates physical decline).
   * Mental attributes are protected and do not decline.
   */
  public static applyAnnualAging(
    player: SimPlayer,
    referenceDate: string = '2024-07-01',
    seed: number = 42
  ): PlayerProgressionResult {
    const age = this.resolvePlayerAge(player, referenceDate);
    const phase = this.getAgePhase(age);
    const initialOvr = player.overallRating;
    const potential = player.potentialRating;
    const attributeDeltas: AttributeProgressionDelta[] = [];

    // Position-specific aging onset: goalkeepers peak later and decline more gradually
    const isGk = player.primaryPosition === 'GK';
    const isSpeedDependent =
      player.primaryPosition === 'LW' ||
      player.primaryPosition === 'RW' ||
      player.primaryPosition === 'ST' ||
      player.primaryPosition === 'CF';
    const declineStartAge = isGk ? 33 : 30;

    if (age >= declineStartAge) {
      const prng = new DeterministicPRNG(seed + age * 101);
      const naturalFitness = player.attributes.naturalFitness ?? 50;

      // Higher natural fitness decreases probability and severity of physical drop
      const fitnessProtection = Math.min(0.85, naturalFitness / 110);
      const baseDeclineChance = Math.min(
        0.90,
        (isGk ? 0.25 : isSpeedDependent ? 0.42 : 0.35) + (age - declineStartAge) * 0.12
      );
      const effectiveDeclineChance = Math.max(0.12, baseDeclineChance - fitnessProtection);

      // Position-relevant physical / reaction attributes subject to age decline
      const physicalAttrs: Array<keyof PlayerAttributes> = isGk
        ? ['agility', 'jumpingReach', 'gkReflexes', 'gkDiving']
        : ['pace', 'acceleration', 'agility', 'stamina', 'jumpingReach'];

      for (const attr of physicalAttrs) {
        if (prng.chance(effectiveDeclineChance)) {
          const prevVal = player.attributes[attr] ?? 50;
          if (prevVal > this.CONFIG.minAttributeValue) {
            const drop = age >= (isGk ? 36 : 34) && prng.chance(0.4) ? 2 : 1;
            const newVal = Math.max(this.CONFIG.minAttributeValue, prevVal - drop);
            (player.attributes as any)[attr] = newVal;

            attributeDeltas.push({
              attribute: attr,
              previousValue: prevVal,
              newValue: newVal,
              delta: newVal - prevVal,
            });
          }
        }
      }

      // Veteran experience: small chance of mental / positioning refinement
      if (prng.chance(0.35)) {
        const mentalAttrs: Array<keyof PlayerAttributes> = isGk
          ? ['gkPositioning', 'anticipation', 'composure', 'decisions']
          : ['anticipation', 'composure', 'decisions', 'positioning'];
        const chosenMental = prng.shuffle(mentalAttrs)[0];
        const prevMental = player.attributes[chosenMental] ?? 50;
        if (prevMental < this.CONFIG.maxAttributeValue) {
          const newMental = prevMental + 1;
          (player.attributes as any)[chosenMental] = newMental;
          attributeDeltas.push({
            attribute: chosenMental,
            previousValue: prevMental,
            newValue: newMental,
            delta: 1,
          });
        }
      }
    }

    // Recompute OVR after aging adjustments
    const updatedOvr = calculateOvr(player.attributes, player.primaryPosition);
    player.overallRating = Math.min(player.potentialRating, updatedOvr);

    return {
      playerId: player.id,
      primaryPosition: player.primaryPosition,
      age,
      phase,
      earnedXp: 0,
      attributeDeltas,
      previousOvr: initialOvr,
      newOvr: player.overallRating,
      ovrDelta: player.overallRating - initialOvr,
      potentialRating: potential,
      cappedByPotential: false,
    };
  }

  /**
   * Evaluates whether a senior player retires at the end of a season based on
   * age, position (GKs play longer), current OVR, contract status, and injury proneness.
   * Never uses a single mandatory retirement age.
   */
  public static evaluateRetirement(
    player: SimPlayer,
    referenceDate: string = '2024-07-01',
    seed: number = 42,
    hasActiveContract: boolean = Boolean(player.clubId)
  ): { shouldRetire: boolean; age: number; reason?: string } {
    if (player.isRetired) {
      return { shouldRetire: false, age: this.resolvePlayerAge(player, referenceDate) };
    }

    const age = this.resolvePlayerAge(player, referenceDate);
    const isGk = player.primaryPosition === 'GK';
    const minAge = isGk ? 34 : 32;
    if (age < minAge) {
      return { shouldRetire: false, age };
    }

    // Age baseline probability
    let prob = isGk ? 0.04 + Math.max(0, age - 34) * 0.14 : 0.05 + Math.max(0, age - 32) * 0.15;

    // Ability modifier: low OVR players retire earlier; high OVR stars extend careers
    if (player.overallRating < 60) prob += 0.22;
    else if (player.overallRating < 66) prob += 0.10;
    else if (player.overallRating >= 78) prob -= 0.14;

    // Contract / playing opportunity modifier
    if (!player.clubId || !hasActiveContract) {
      prob += 0.25;
    }

    // Availability / injury modifier
    const injuryProneness = player.attributes?.injuryProneness ?? 30;
    if (injuryProneness >= 70 || player.isInjured) {
      prob += 0.15;
    }

    // Hard natural ceiling (extremely rare to play past 41/43)
    if (age >= (isGk ? 42 : 40)) {
      prob = Math.max(prob, 0.92);
    }

    const clampedProb = Math.max(0, Math.min(0.98, prob));
    const prng = new DeterministicPRNG(seed + age * 131);
    const shouldRetire = prng.chance(clampedProb);
    return {
      shouldRetire,
      age,
      reason: shouldRetire
        ? `Retired at age ${age} (${player.clubId ? 'end of season' : 'unattached free agent'})`
        : undefined,
    };
  }

  /**
   * Applies daily training XP directly into player.progressionXp and converts
   * accumulated XP into bounded attribute & OVR progression without triggering
   * post-match condition/injury/disciplinary mutations.
   */
  public static applyTrainingXp(
    player: SimPlayer,
    rawTrainingXp: number,
    referenceDate: string = '2024-07-01',
    seed: number = 42,
    preferredAttrs?: Array<keyof PlayerAttributes>
  ): PlayerProgressionResult {
    const age = this.resolvePlayerAge(player, referenceDate);
    const phase = this.getAgePhase(age);
    const initialOvr = player.overallRating;
    const potential = player.potentialRating;

    if (rawTrainingXp <= 0 || initialOvr >= potential) {
      return {
        playerId: player.id,
        primaryPosition: player.primaryPosition,
        age,
        phase,
        earnedXp: 0,
        attributeDeltas: [],
        previousOvr: initialOvr,
        newOvr: initialOvr,
        ovrDelta: 0,
        potentialRating: potential,
        cappedByPotential: initialOvr >= potential,
      };
    }

    const ageMult = this.calculateAgeMultiplier(age);
    const headroomMult = this.calculatePotentialHeadroomMultiplier(initialOvr, potential);
    const earnedXp = Math.max(0, rawTrainingXp * ageMult * headroomMult);

    let currentBank = (player.progressionXp ?? 0) + earnedXp;
    const xpThreshold = this.CONFIG.xpPerAttributePoint;
    const attributeDeltas: AttributeProgressionDelta[] = [];
    let cappedByPotential = false;

    if (currentBank >= xpThreshold) {
      const prng = new DeterministicPRNG(seed + Math.floor(currentBank * 13));

      while (currentBank >= xpThreshold) {
        const targetAttr = this.selectTargetAttributeForProgression(
          player.primaryPosition,
          player.attributes,
          prng,
          preferredAttrs
        );

        if (!targetAttr) break;

        const prevVal = player.attributes[targetAttr] ?? 50;
        if (prevVal >= this.CONFIG.maxAttributeValue) break;

        const newVal = Math.min(this.CONFIG.maxAttributeValue, prevVal + 1);
        (player.attributes as any)[targetAttr] = newVal;
        currentBank -= xpThreshold;

        const checkOvr = calculateOvr(player.attributes, player.primaryPosition);
        if (checkOvr > potential) {
          (player.attributes as any)[targetAttr] = prevVal;
          currentBank = Math.min(currentBank, xpThreshold - 1);
          cappedByPotential = true;
          break;
        }

        attributeDeltas.push({
          attribute: targetAttr,
          previousValue: prevVal,
          newValue: newVal,
          delta: 1,
        });
      }
    }

    player.progressionXp = Math.max(0, Math.round(currentBank * 100) / 100);
    if (attributeDeltas.length > 0) {
      const finalOvr = calculateOvr(player.attributes, player.primaryPosition);
      player.overallRating = Math.min(potential, finalOvr);
    }

    return {
      playerId: player.id,
      primaryPosition: player.primaryPosition,
      age,
      phase,
      earnedXp: Math.round(earnedXp * 100) / 100,
      attributeDeltas,
      previousOvr: initialOvr,
      newOvr: player.overallRating,
      ovrDelta: player.overallRating - initialOvr,
      potentialRating: potential,
      cappedByPotential,
    };
  }

  /**
   * Deterministically selects a candidate attribute for progression based on positional relevance.
   */
  private static selectTargetAttributeForProgression(
    position: Position,
    attributes: PlayerAttributes,
    prng: DeterministicPRNG,
    preferredAttrs?: Array<keyof PlayerAttributes>
  ): keyof PlayerAttributes | null {
    const weights = POSITIONAL_WEIGHTS[position] || POSITIONAL_WEIGHTS.CM;
    const candidates: Array<{ attr: keyof PlayerAttributes; weight: number }> = [];

    for (const [attrName, weight] of Object.entries(weights)) {
      if (typeof weight === 'number' && weight > 0) {
        const key = attrName as keyof PlayerAttributes;
        const currentVal = attributes[key] ?? 50;
        if (currentVal < this.CONFIG.maxAttributeValue) {
          const boost = preferredAttrs && preferredAttrs.includes(key) ? 2.5 : 1.0;
          candidates.push({ attr: key, weight: weight * boost });
        }
      }
    }

    if (candidates.length === 0) {
      return null;
    }

    // Weighted random selection
    const totalWeight = candidates.reduce((sum, c) => sum + c.weight, 0);
    let r = prng.next() * totalWeight;

    for (const cand of candidates) {
      r -= cand.weight;
      if (r <= 0) {
        return cand.attr;
      }
    }

    return candidates[candidates.length - 1].attr;
  }
}
