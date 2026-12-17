import { PlayerAttributes, Position } from '../types/index.js';

type AttributeWeights = Partial<Record<keyof PlayerAttributes, number>>;

export const POSITIONAL_WEIGHTS: Record<Position, AttributeWeights> = {
  GK: {
    gkReflexes: 0.25,
    gkDiving: 0.20,
    gkPositioning: 0.20,
    gkHandling: 0.15,
    gkOneOnOnes: 0.10,
    anticipation: 0.05,
    composure: 0.05,
  },
  CB: {
    standingTackle: 0.15,
    slidingTackle: 0.12,
    marking: 0.12,
    headingAccuracy: 0.12,
    strength: 0.12,
    jumpingReach: 0.10,
    positioning: 0.10,
    anticipation: 0.09,
    pace: 0.08,
  },
  LB: {
    pace: 0.15,
    acceleration: 0.12,
    stamina: 0.12,
    standingTackle: 0.12,
    crossing: 0.12,
    dribbling: 0.10,
    positioning: 0.09,
    anticipation: 0.09,
    shortPassing: 0.09,
  },
  RB: {
    pace: 0.15,
    acceleration: 0.12,
    stamina: 0.12,
    standingTackle: 0.12,
    crossing: 0.12,
    dribbling: 0.10,
    positioning: 0.09,
    anticipation: 0.09,
    shortPassing: 0.09,
  },
  LWB: {
    pace: 0.16,
    acceleration: 0.14,
    stamina: 0.14,
    crossing: 0.14,
    dribbling: 0.12,
    standingTackle: 0.10,
    shortPassing: 0.10,
    workRateAttacking: 0.10,
  },
  RWB: {
    pace: 0.16,
    acceleration: 0.14,
    stamina: 0.14,
    crossing: 0.14,
    dribbling: 0.12,
    standingTackle: 0.10,
    shortPassing: 0.10,
    workRateAttacking: 0.10,
  },
  DM: {
    standingTackle: 0.15,
    marking: 0.14,
    positioning: 0.14,
    stamina: 0.12,
    shortPassing: 0.12,
    strength: 0.10,
    anticipation: 0.09,
    decisions: 0.08,
    workRateDefending: 0.06,
  },
  CM: {
    shortPassing: 0.18,
    vision: 0.15,
    ballControl: 0.14,
    stamina: 0.12,
    decisions: 0.11,
    longPassing: 0.10,
    composure: 0.10,
    positioning: 0.10,
  },
  LM: {
    pace: 0.15,
    acceleration: 0.14,
    dribbling: 0.14,
    crossing: 0.14,
    shortPassing: 0.12,
    ballControl: 0.11,
    stamina: 0.10,
    vision: 0.10,
  },
  RM: {
    pace: 0.15,
    acceleration: 0.14,
    dribbling: 0.14,
    crossing: 0.14,
    shortPassing: 0.12,
    ballControl: 0.11,
    stamina: 0.10,
    vision: 0.10,
  },
  CAM: {
    vision: 0.18,
    shortPassing: 0.16,
    dribbling: 0.14,
    ballControl: 0.14,
    composure: 0.10,
    flair: 0.10,
    longShots: 0.09,
    decisions: 0.09,
  },
  LW: {
    pace: 0.18,
    acceleration: 0.16,
    dribbling: 0.16,
    finishing: 0.12,
    ballControl: 0.12,
    crossing: 0.10,
    agility: 0.08,
    flair: 0.08,
  },
  RW: {
    pace: 0.18,
    acceleration: 0.16,
    dribbling: 0.16,
    finishing: 0.12,
    ballControl: 0.12,
    crossing: 0.10,
    agility: 0.08,
    flair: 0.08,
  },
  ST: {
    finishing: 0.22,
    offTheBall: 0.16,
    composure: 0.14,
    shotPower: 0.12,
    acceleration: 0.10,
    headingAccuracy: 0.09,
    pace: 0.09,
    dribbling: 0.08,
  },
  CF: {
    finishing: 0.18,
    shortPassing: 0.15,
    ballControl: 0.15,
    vision: 0.14,
    composure: 0.14,
    dribbling: 0.12,
    offTheBall: 0.12,
  },
};

/**
 * Calculates a player's Overall Rating (1-100) based on their attributes and position.
 */
export function calculateOvr(attributes: PlayerAttributes, position: Position): number {
  const weights = POSITIONAL_WEIGHTS[position] || POSITIONAL_WEIGHTS.CM;
  let totalScore = 0;
  let totalWeight = 0;

  for (const [attrName, weight] of Object.entries(weights)) {
    if (typeof weight === 'number') {
      const val = attributes[attrName as keyof PlayerAttributes] ?? 50;
      totalScore += val * weight;
      totalWeight += weight;
    }
  }

  if (totalWeight === 0) return 50;
  const rawOvr = totalScore / totalWeight;
  return Math.min(100, Math.max(1, Math.round(rawOvr)));
}
