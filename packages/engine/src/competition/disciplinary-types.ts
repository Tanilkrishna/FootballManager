import type {
  GranularActiveSuspension,
} from '../types/index.js';

export type SuspensionScope = 'COMPETITION_ONLY' | 'DOMESTIC_ASSOCIATION';

export interface YellowCardThresholdRule {
  readonly threshold: number;
  readonly banMatches: number;
}

export interface DisciplinaryRegulations {
  readonly yellowCardThresholds: readonly YellowCardThresholdRule[];
  readonly repeatEveryNYellows?: number;
  readonly directRedBanMatches: number;
  readonly secondYellowBanMatches: number;
  readonly suspensionScope: SuspensionScope;
  readonly domesticCountry?: string;
  readonly accumulationResetRound?: number;
}

export interface DisciplinaryRecordResult {
  readonly playerId: string;
  readonly playerName?: string;
  readonly cardType: 'YELLOW_CARD' | 'RED_CARD';
  readonly isSecondYellow?: boolean;
  readonly competitionId: string;
  readonly yellowCountInCompetition: number;
  readonly totalYellowCount: number;
  readonly newSuspension?: GranularActiveSuspension;
}

export interface DisciplinaryServedResult {
  readonly playerId: string;
  readonly playerName?: string;
  readonly suspensionId: string;
  readonly competitionId: string;
  readonly matchesRemaining: number;
  readonly isFullyServed: boolean;
}

export interface DisciplinaryProcessResult {
  readonly cardsRecorded: DisciplinaryRecordResult[];
  readonly suspensionsServed: DisciplinaryServedResult[];
  readonly newSuspensionsCreated: GranularActiveSuspension[];
}

export interface RecordDisciplinaryOptions {
  readonly matchDate?: string;
  readonly seed?: number;
  readonly competitionCountry?: string;
}
