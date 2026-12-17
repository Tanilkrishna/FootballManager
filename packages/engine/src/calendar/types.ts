import { Fixture } from '../types/index.js';

export type TransferWindowType = 'SUMMER' | 'WINTER';

export interface TransferWindow {
  name: string;
  startDate: Date;
  endDate: Date;
  type: TransferWindowType;
}

export interface InternationalBreak {
  name: string;
  startDate: Date;
  endDate: Date;
}

export interface SeasonSchedule {
  season: string;
  seasonStartDate: Date;
  seasonEndDate: Date;
  leagueKickoffDate: Date;
  leagueConclusionDate: Date;
  transferWindows: TransferWindow[];
  internationalBreaks: InternationalBreak[];
  winterBreak?: {
    startDate: Date;
    endDate: Date;
  };
}

export type SlotType = 'WEEKEND' | 'MIDWEEK' | 'RESERVE';

export interface MatchSlot {
  date: Date;
  slotType: SlotType;
  allowsDomestic: boolean;
  allowsContinental: boolean;
}

export interface MatchConditionDecayOptions {
  tempo?: 'SLOW' | 'NORMAL' | 'FAST';
  pressingIntensity?: 'LOW' | 'BALANCED' | 'HIGH';
}

export interface PlayerRecoveryResult {
  playerId: string;
  previousCondition: number;
  newCondition: number;
  recoveredAmount: number;
  naturalFitness: number;
  conditionCeiling?: number;
  previousFatigue?: number;
  newFatigue?: number;
  fatigueDissipated?: number;
  previousSharpness?: number | null;
  newSharpness?: number | null;
  sharpnessDelta?: number;
}

export interface DayAdvanceResult {
  currentDate: Date;
  currentSeason: string;
  isMatchday: boolean;
  fixturesToday: Fixture[];
  isTransferWindowOpen: boolean;
  activeTransferWindow: TransferWindow | null;
  isDeadlineDay: boolean;
  isInternationalBreak: boolean;
  activeInternationalBreak: InternationalBreak | null;
  playersRecoveredCount: number;
}

export interface CongestionCheckResult {
  hasConflict: boolean;
  severity: 'NONE' | 'MODERATE' | 'SEVERE';
  restHours: number;
  conflictingFixture?: Fixture;
}

export interface RescheduleResult {
  success: boolean;
  fixtureId: string;
  originalDate: Date;
  newDate?: Date;
  reason?: string;
  error?: string;
}

export interface WorldCalendarState {
  currentDate: string; // ISO-8601
  currentSeason: string;
}
