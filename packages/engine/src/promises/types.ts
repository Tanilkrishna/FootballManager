export type ExtendedSquadRole =
  | 'STAR_PLAYER'
  | 'IMPORTANT_PLAYER'
  | 'REGULAR_STARTER'
  | 'SQUAD_PLAYER'
  | 'ROTATION'
  | 'BACKUP'
  | 'PROSPECT'
  | 'YOUTH_PROSPECT';

export interface PlayingTimeTracker {
  season: string;
  starts: number;
  subAppearances: number;
  minutesPlayed: number;
  eligibleFixtures: number;
  consecutiveOmissions: number;
  unavailableFixtures: number;
  lastMatchDate?: string;
  recordedFixtureIds: string[];
}

export type PromiseType =
  | 'PLAYING_TIME'
  | 'CONTRACT_REVIEW'
  | 'LOAN_OPPORTUNITY'
  | 'TRANSFER_CONSIDERATION'
  | 'SQUAD_ROLE_ADJUSTMENT';

export type PromiseStatus = 'ACTIVE' | 'FULFILLED' | 'BROKEN' | 'CANCELLED' | 'EXPIRED';

export interface PlayerPromise {
  id: string;
  playerId: string;
  clubId: string;
  type: PromiseType;
  title: string;
  createdDate: string;
  deadlineDate: string;
  targetValue: number;
  currentValue: number;
  targetRole?: ExtendedSquadRole;
  status: PromiseStatus;
  resolutionReason?: string;
  resolvedDate?: string;
  linkedOperationId?: string;
}

export type InteractionType =
  | 'PRAISE_PERFORMANCE'
  | 'CRITICIZE_PERFORMANCE'
  | 'PRAISE_TRAINING'
  | 'DISCUSS_PLAYING_TIME'
  | 'DISCUSS_CONTRACT'
  | 'DISCUSS_TRANSFER'
  | 'WELCOME_SIGNING'
  | 'DISCUSS_LEADERSHIP'
  | 'ENCOURAGE_INJURED'
  | 'ADDRESS_BROKEN_PROMISE';

export type InteractionOutcome =
  | 'POSITIVE'
  | 'NEUTRAL'
  | 'NEGATIVE'
  | 'CONCERN_RESOLVED'
  | 'CONCERN_REMAINS';

export interface InteractionRecord {
  id: string;
  date: string;
  type: InteractionType;
  outcome: InteractionOutcome;
  playerResponse: string;
  trustDelta: number;
  respectDelta: number;
  confidenceDelta: number;
}

export interface ManagerPlayerRelationship {
  playerId: string;
  trust: number;      // 0 - 100
  respect: number;    // 0 - 100
  confidence: number; // 0 - 100
  activeDisputes: string[];
  recentInteractions: InteractionRecord[];
  cooldowns: Partial<Record<InteractionType, string>>; // YYYY-MM-DD until which interaction is on cooldown
}
