import { SimPlayer, TacticalSetup } from '../types/index.js';

export type Formation = '4-3-3' | '4-2-3-1' | '3-5-2' | '4-4-2' | '5-3-2' | '3-4-3';

export type Mentality = 'VERY_DEFENSIVE' | 'DEFENSIVE' | 'BALANCED' | 'ATTACKING' | 'VERY_ATTACKING';

export type Tempo = 'SLOW' | 'NORMAL' | 'FAST';

export type PressingIntensity = 'LOW' | 'BALANCED' | 'HIGH';

export type DefensiveLine = 'DEEP' | 'BALANCED' | 'HIGH';

export type Width = 'NARROW' | 'BALANCED' | 'WIDE';

export type PassingStyle = 'SHORT' | 'MIXED' | 'DIRECT';

export type BuildUp = 'PATIENT' | 'MIXED' | 'FAST_TRANSITION';

export type DefensiveTransition = 'REGROUP' | 'COUNTER_PRESS';

export type TacticalPhilosophy =
  | 'TIKI_TAKA'
  | 'GEGENPRESS'
  | 'DIRECT_COUNTER'
  | 'PARK_THE_BUS'
  | 'WING_PLAY'
  | 'BALANCED'
  | 'POSSESSION_CONTROL';

export interface ManagerProfile {
  id: string;
  name: string;
  clubId: string;
  preferredFormations: Formation[];
  tacticalPhilosophy: TacticalPhilosophy;
  attackingMentality: Mentality;
  defensiveMentality: Mentality;
  pressingIntensity: PressingIntensity;
  defensiveLinePreference: DefensiveLine;
  preferredPlayingStyle: {
    tempo: Tempo;
    passingStyle: PassingStyle;
    width: Width;
  };
  squadRotationTendency: number; // 0 - 100
  youthDevelopmentPreference: number; // 0 - 100
  riskTolerance: number; // 0 - 100
  substitutionTendency: {
    proactive: number; // 0 - 100
    aggression: number; // 0 - 100
    timingStartMinute: number; // e.g. 55 - 70
  };
}

export interface TacticalDecisionContext {
  competitionId?: string;
  opponentClubId?: string;
  opponentFormation?: Formation;
  opponentReputation?: number;
  ownReputation?: number;
  isHome: boolean;
  competitionPriority?: number; // 1 (lowest) to 5 (highest)
  fixtureImportance?: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  restHoursRemaining?: number;
  upcomingMatchInDays?: number;
  upcomingOpponentReputation?: number;
  aiRotationQuality?: number;
}

export interface SquadSelectionResult {
  starters: SimPlayer[];
  substitutes: SimPlayer[];
  formation: Formation;
  selectionExplanation: Record<string, string>;
  excludedInjured: string[];
  excludedSuspended: string[];
  rotationRested: string[];
}

export interface MatchStateSnapshot {
  minute: number;
  isHome: boolean;
  scoreFor: number;
  scoreAgainst: number;
  isExtraTime?: boolean;
  activePlayers: SimPlayer[];
  benchPlayers: SimPlayer[];
  sentOffPlayerIds: string[];
  subsUsed: number;
  maxSubs: number;
  stoppageWindowsUsed: number;
  maxStoppageWindows: number;
  currentTactics: TacticalSetup;
}

export interface SubstitutionDecision {
  shouldSubstitute: boolean;
  playerOut?: SimPlayer;
  playerIn?: SimPlayer;
  reason?: string;
  tacticalAdjustment?: Partial<TacticalSetup>;
}

export interface SerializedManagerData {
  profile: ManagerProfile;
  decisionLog: string[];
  decisionLogOffset?: number;
  isHumanControlled?: boolean;
}
