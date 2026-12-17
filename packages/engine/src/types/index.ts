import type { PlayerPersonalityProfile } from '../personality/types.js';
import type { PlayerHappinessState } from '../morale/types.js';
import type { ExtendedSquadRole, PlayingTimeTracker } from '../promises/types.js';

export type Position =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'LWB'
  | 'RWB'
  | 'DM'
  | 'CM'
  | 'LM'
  | 'RM'
  | 'CAM'
  | 'LW'
  | 'RW'
  | 'ST'
  | 'CF';

export interface PlayerAttributes {
  // Technical (1-100)
  ballControl: number;
  crossing: number;
  curve: number;
  dribbling: number;
  finishing: number;
  freeKickAccuracy: number;
  headingAccuracy: number;
  longPassing: number;
  longShots: number;
  marking: number;
  penalties: number;
  shortPassing: number;
  shotPower: number;
  slidingTackle: number;
  standingTackle: number;
  volleys: number;

  // Mental (1-100)
  aggression: number;
  anticipation: number;
  composure: number;
  concentration: number;
  decisions: number;
  determination: number;
  flair: number;
  leadership: number;
  offTheBall: number;
  positioning: number;
  teamwork: number;
  vision: number;
  workRateAttacking: number;
  workRateDefending: number;

  // Physical (1-100)
  acceleration: number;
  agility: number;
  balance: number;
  jumpingReach: number;
  naturalFitness: number;
  pace: number;
  stamina: number;
  strength: number;

  // Goalkeeping (1-100)
  gkDiving: number;
  gkHandling: number;
  gkKicking: number;
  gkPositioning: number;
  gkReflexes: number;
  gkOneOnOnes: number;

  // Hidden Characteristics (1-100)
  injuryProneness: number;
  consistency: number;
  bigMatchTemperament: number;
  controversy: number;
  ambition: number;
  loyalty: number;
}

export interface GranularActiveInjury {
  readonly id: string;
  readonly isLegacyUnclassified: false;
  readonly isQuarantined?: false;
  readonly originEventId: string;
  readonly type: string;
  readonly severity: 'MINOR' | 'MODERATE' | 'SEVERE';
  readonly status: 'TREATMENT' | 'LIGHT_TRAINING';
  readonly daysRemaining: number;
  readonly totalDays: number;
  readonly description: string;
  readonly occurredDate: string; // ISO 'YYYY-MM-DD'
}

export interface LegacyUnclassifiedInjury {
  readonly id: string;
  readonly isLegacyUnclassified: true;
  readonly isQuarantined?: false;
  readonly originEventId: null;
  readonly type: 'UNCLASSIFIED';
  readonly severity: null;
  readonly status: 'TREATMENT';
  readonly daysRemaining: number | null;
  readonly totalDays: number | null;
  readonly description: string;
  readonly occurredDate: null;
}

export interface QuarantinedInjuryRecord {
  readonly id: string;
  readonly isLegacyUnclassified: false;
  readonly isQuarantined: true;
  readonly quarantineReason: string;
  readonly rawPayload: unknown;
  readonly status: 'TREATMENT';
  readonly daysRemaining: null;
  readonly totalDays: null;
}

export type ActiveInjuryState =
  | GranularActiveInjury
  | LegacyUnclassifiedInjury
  | QuarantinedInjuryRecord;

export type SuspensionScopeType = 'KNOWN_COMPETITION' | 'UNKNOWN_SCOPE';

export interface GranularActiveSuspension {
  readonly id: string;
  readonly scopeType: 'KNOWN_COMPETITION';
  readonly isLegacyUnclassified: false;
  readonly isQuarantined?: false;
  readonly competitionId: string;
  readonly applicableCompetitionIds?: string[];
  readonly matchesRemaining: number;
  readonly totalMatches: number;
  readonly reason: 'RED_CARD' | 'YELLOW_ACCUMULATION' | 'DISCIPLINARY';
  readonly startDate: string; // ISO 'YYYY-MM-DD'
}

export interface LegacyUnclassifiedSuspension {
  readonly id: string;
  readonly scopeType: 'UNKNOWN_SCOPE';
  readonly isLegacyUnclassified: true;
  readonly isQuarantined?: false;
  readonly competitionId: null;
  readonly matchesRemaining: number | null;
  readonly totalMatches: number | null;
  readonly reason: 'UNCLASSIFIED';
  readonly startDate: null;
}

export interface QuarantinedSuspensionRecord {
  readonly id: string;
  readonly scopeType: 'UNKNOWN_SCOPE';
  readonly isLegacyUnclassified: false;
  readonly isQuarantined: true;
  readonly quarantineReason: string;
  readonly rawPayload: unknown;
  readonly competitionId: null;
  readonly matchesRemaining: null;
  readonly totalMatches: null;
}

export type ActiveSuspensionState =
  | GranularActiveSuspension
  | LegacyUnclassifiedSuspension
  | QuarantinedSuspensionRecord;

export interface SimPlayer {
  id: string;
  name: string;
  primaryPosition: Position;
  overallRating: number;
  potentialRating: number;
  condition: number; // 0 - 100
  morale?: number; // 0 - 100 (default 70 when uninitialized)
  cumulativeFatigue?: number; // 0 - 100
  matchSharpness?: number | null; // 0 - 100, null on unmigrated legacy saves
  progressionXp?: number;
  personality?: PlayerPersonalityProfile;
  happiness?: PlayerHappinessState;
  playingTimeStats?: PlayingTimeTracker;
  extendedSquadRole?: ExtendedSquadRole;
  activeInjury?: ActiveInjuryState | null;
  activeSuspensions?: ActiveSuspensionState[];
  attributes: PlayerAttributes;
  clubId?: string;
  secondaryPositions?: Position[];
  positions?: Array<{ position: Position; proficiency: number; isPrimary: boolean }>;
  isInjured?: boolean;
  injuryWeeksRemaining?: number;
  injuryDaysRemaining?: number;
  injuryDescription?: string;
  isSuspended?: boolean;
  suspensionMatchesRemaining?: number;
  yellowCardCount?: number;
  redCardCount?: number;
  competitionYellowCards?: Record<string, number>;
  dateOfBirth?: string;
  age?: number;
  nationality?: string;
  wageWeeklyEur?: number;
  marketValueEur?: number;
  provenanceJson?: string | null;
  isRetired?: boolean;
  retiredAt?: string;
  /** True once full retired profile (attributes, provenanceJson) has been durably archived to career_player_archives */
  isArchived?: boolean;
}

export interface TacticalSetup {
  formation: '4-3-3' | '4-2-3-1' | '3-5-2' | '4-4-2' | '5-3-2' | '3-4-3';
  mentality: 'VERY_DEFENSIVE' | 'DEFENSIVE' | 'BALANCED' | 'ATTACKING' | 'VERY_ATTACKING';
  tempo: 'SLOW' | 'NORMAL' | 'FAST';
  pressingIntensity: 'LOW' | 'BALANCED' | 'HIGH';
  defensiveLine?: 'DEEP' | 'BALANCED' | 'HIGH';
  width?: 'NARROW' | 'BALANCED' | 'WIDE';
  passingStyle?: 'SHORT' | 'MIXED' | 'DIRECT';
  counterAttack?: boolean;
  defensiveTransition?: 'REGROUP' | 'COUNTER_PRESS';
  buildUp?: 'PATIENT' | 'MIXED' | 'FAST_TRANSITION';
}

export interface SetPieceTakers {
  penaltyTakerId?: string;
  freeKickTakerId?: string;
  cornerTakerId?: string;
}

export interface TeamLineup {
  clubId: string;
  clubName: string;
  tactics: TacticalSetup;
  starters: SimPlayer[]; // 11 players
  substitutes: SimPlayer[];
  captainId?: string;
  viceCaptainId?: string;
  roles?: Record<string, string>;
  assignedPositions?: Record<string, Position>;
  setPieces?: SetPieceTakers;
  tacticalFamiliarity?: number;
}

export interface MatchEvent {
  minute: number;
  second: number;
  type: 'GOAL' | 'PENALTY_GOAL' | 'OWN_GOAL' | 'SHOT_SAVED' | 'SHOT_OFF_TARGET' | 'YELLOW_CARD' | 'RED_CARD' | 'INJURY' | 'SUBSTITUTION';
  teamId: string;
  primaryPlayerId: string;
  primaryPlayerName: string;
  secondaryPlayerId?: string;
  secondaryPlayerName?: string;
  detail?: string;
  xG?: number;
}

export interface MatchStats {
  homeScore: number;
  awayScore: number;
  homeXG: number;
  awayXG: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homePossessionPct: number;
  awayPossessionPct: number;
  homePassesCompleted: number;
  awayPassesCompleted: number;
  homeFouls: number;
  awayFouls: number;
  homeYellowCards: number;
  awayYellowCards: number;
  homeRedCards: number;
  awayRedCards: number;
}

export interface MatchResult {
  homeClubId: string;
  awayClubId: string;
  stats: MatchStats;
  events: MatchEvent[];
  seed: number;
}


export type FixtureStatus =
  | 'SCHEDULED'
  | 'PLAYING'
  | 'COMPLETED'
  | 'POSTPONED'
  | 'RESCHEDULED'
  | 'ABANDONED'
  | 'CANCELLED';

export type ScheduleProvenance = 'OFFICIAL_HISTORICAL_INGESTION' | 'PROCEDURALLY_GENERATED_SCHEDULE';

export interface FixtureStatusHistoryEntry {
  sequenceNumber?: number;
  timestamp: string;
  previousStatus: FixtureStatus;
  newStatus: FixtureStatus;
  date: string | Date;
  reason?: string;
  authority?: string;
  previousHash?: string;
  currentHash?: string;
}

export interface Fixture {
  id: string;
  competitionId: string;
  season: string;
  round: number;
  matchday?: number;
  homeClubId: string;
  awayClubId: string;
  scheduledDate: string | Date;
  status: FixtureStatus;
  homeScore?: number | null;
  awayScore?: number | null;
  isVerified: boolean;
  isHistorical?: boolean;
  scheduleProvenance?: ScheduleProvenance;
  matchEventsJson?: string | null;
  extraTime?: boolean;
  penaltyHomeScore?: number | null;
  penaltyAwayScore?: number | null;
  leg?: 1 | 2;
  aggregateHomeScore?: number | null;
  aggregateAwayScore?: number | null;
  postponedReason?: string | null;
  originalScheduledDate?: string | Date | null;
  isGeneratedDate?: boolean;
  provisionalSlot?: boolean;
  rescheduledCount?: number;
  statusHistory?: FixtureStatusHistoryEntry[];
}

export interface SimClub {
  id: string;
  name: string;
  shortName: string;
  competitionId: string;
  reputation: number;
  primaryColor?: string;
  secondaryColor?: string;
  balanceEur?: bigint | number;
  transferBudgetEur?: bigint | number;
  weeklyWageBudgetEur?: bigint | number;
  trainingFacilities?: number;
  youthFacilities?: number;
}

export type CompetitionFormat = 'LEAGUE' | 'KNOCKOUT' | 'TWO_LEGGED_KNOCKOUT' | 'GROUP_KNOCKOUT';
export type TieBreakerRule = 'GOAL_DIFFERENCE' | 'HEAD_TO_HEAD' | 'GOALS_SCORED' | 'WINS';

export interface CompetitionRules {
  pointsForWin: number;
  pointsForDraw: number;
  pointsForLoss: number;
  tieBreakers: TieBreakerRule[];
  relegationSlots: number;
  promotionSlots: number;
  continentalSlots: {
    championsLeague: number[];
    europaLeague: number[];
    conferenceLeague: number[];
  };
}

export interface SimCompetition {
  id: string;
  name: string;
  code: string;
  country: string;
  confederation?: string;
  tier: number;
  reputation: number;
  format: CompetitionFormat;
  teamsCount: number;
  relegationSlots: number;
  promotionSlots: number;
  continentalSlots: number;
  active: boolean;
  rules?: CompetitionRules;
}

export interface StandingEntry {
  position: number;
  clubId: string;
  clubName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
  status?: 'CHAMPION' | 'PROMOTED' | 'RELEGATED' | 'CONTINENTAL_CL' | 'CONTINENTAL_EL' | 'CONTINENTAL_CONF';
}
