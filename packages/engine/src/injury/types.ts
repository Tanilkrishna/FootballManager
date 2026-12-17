import { GranularActiveInjury } from '../types/index.js';

export type InjuryBodyPart =
  | 'HEAD'
  | 'UPPER_BODY'
  | 'GROIN_PELVIS'
  | 'THIGH'
  | 'KNEE'
  | 'LOWER_LEG'
  | 'ANKLE'
  | 'FOOT';

export type InjurySeverity = 'MINOR' | 'MODERATE' | 'SEVERE';

export interface InjuryTypeDefinition {
  readonly type: string;
  readonly name: string;
  readonly bodyPart: InjuryBodyPart;
  readonly minDays: Record<InjurySeverity, number>;
  readonly maxDays: Record<InjurySeverity, number>;
  readonly lightTrainingRatio: number; // Fraction of recovery spent in light training (e.g. 0.25)
  readonly recurrenceRiskFactor: number; // Multiplier on recurrence within 30 days
  readonly conditionCap: {
    readonly TREATMENT: number;
    readonly LIGHT_TRAINING: number;
  };
}

export interface GenerateInjuryOptions {
  readonly originEventId?: string;
  readonly matchDate?: string; // 'YYYY-MM-DD'
  readonly eventMinute?: number;
  readonly seed?: number;
  readonly forcedType?: string;
  readonly forcedSeverity?: InjurySeverity;
  readonly detail?: string;
}

export interface InjuryHealingAdvanceResult {
  readonly playerId: string;
  readonly previousDaysRemaining: number | null;
  readonly newDaysRemaining: number | null;
  readonly daysHealed: number;
  readonly previousStatus: 'TREATMENT' | 'LIGHT_TRAINING' | null;
  readonly newStatus: 'TREATMENT' | 'LIGHT_TRAINING' | null;
  readonly isHealed: boolean;
  readonly activeInjury: GranularActiveInjury | null;
}
