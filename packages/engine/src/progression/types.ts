import { PlayerAttributes, Position } from '../types/index.js';

export type AgeDevelopmentPhase = 'DEVELOPMENT' | 'MATURING' | 'PEAK' | 'VETERAN' | 'DECLINE';

export interface AttributeProgressionDelta {
  readonly attribute: keyof PlayerAttributes;
  readonly previousValue: number;
  readonly newValue: number;
  readonly delta: number;
}

export interface PlayerProgressionResult {
  readonly playerId: string;
  readonly primaryPosition: Position;
  readonly age: number;
  readonly phase: AgeDevelopmentPhase;
  readonly earnedXp: number;
  readonly attributeDeltas: AttributeProgressionDelta[];
  readonly previousOvr: number;
  readonly newOvr: number;
  readonly ovrDelta: number;
  readonly potentialRating: number;
  readonly cappedByPotential: boolean;
}

export interface MatchProgressionOptions {
  readonly fixtureId?: string;
  readonly matchDate?: string;
  readonly seed?: number;
  readonly referenceDate?: string;
}

export interface ProgressionConfig {
  readonly baseMatchXp: number;
  readonly xpPerAttributePoint: number;
  readonly ageBracketMultipliers: Record<AgeDevelopmentPhase, number>;
  readonly minAttributeValue: number;
  readonly maxAttributeValue: number;
}
