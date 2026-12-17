import { Position, MatchStats } from '../types/index.js';

export type MatchPhase =
  | 'PRE_MATCH'
  | 'FIRST_HALF'
  | 'HALF_TIME'
  | 'SECOND_HALF'
  | 'FULL_TIME_PENDING_EXTRA_TIME'
  | 'EXTRA_TIME_FIRST_HALF'
  | 'EXTRA_TIME_HALF_TIME'
  | 'EXTRA_TIME_SECOND_HALF'
  | 'PENALTY_SHOOTOUT'
  | 'COMPLETED'
  | 'ABANDONED';

export type MatchEventType =
  | 'KICK_OFF'
  | 'PASS'
  | 'KEY_PASS'
  | 'SHOT'
  | 'SHOT_ON_TARGET'
  | 'SHOT_OFF_TARGET'
  | 'BLOCKED_SHOT'
  | 'SAVE'
  | 'GOAL'
  | 'PENALTY_GOAL'
  | 'OWN_GOAL'
  | 'ASSIST'
  | 'CORNER'
  | 'OFFSIDE'
  | 'FOUL'
  | 'YELLOW_CARD'
  | 'SECOND_YELLOW'
  | 'RED_CARD'
  | 'SUBSTITUTION'
  | 'TACTICAL_CHANGE'
  | 'INJURY'
  | 'PENALTY_AWARDED'
  | 'PENALTY_SCORED'
  | 'PENALTY_MISSED'
  | 'HALF_TIME'
  | 'FULL_TIME'
  | 'EXTRA_TIME_START'
  | 'EXTRA_TIME_HALF_TIME'
  | 'EXTRA_TIME_END'
  | 'PENALTY_SHOOTOUT_START'
  | 'MATCH_ABANDONED';

export interface DetailedMatchEvent {
  id: string;
  sequenceNumber: number;
  minute: number;
  addedMinute?: number;
  second: number;
  phase: MatchPhase;
  type: MatchEventType;
  teamId: string;
  teamName?: string;
  primaryPlayerId?: string;
  primaryPlayerName?: string;
  secondaryPlayerId?: string;
  secondaryPlayerName?: string;
  detail?: string;
  xG?: number;
  scoreHome?: number;
  scoreAway?: number;
}

export interface MatchPenaltyAttempt {
  attemptNumber: number; // 1, 2, 3...
  round: number; // 1 to 5, then sudden death 6+
  teamId: string;
  teamName: string;
  shooterId: string;
  shooterName: string;
  gkId: string;
  gkName: string;
  isScored: boolean;
  scoreHomeAfter: number;
  scoreAwayAfter: number;
}

export interface PlayerMatchPerformance {
  playerId: string;
  playerName: string;
  clubId: string;
  position: Position;
  isStarter: boolean;
  subbedInMinute?: number;
  subbedOutMinute?: number;
  minutesPlayed: number;
  rating: number; // 6.0 - 10.0 scale, rounded to 1 decimal place
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  keyPasses: number;
  passesAttempted: number;
  passesCompleted: number;
  tackles: number;
  interceptions: number;
  clearances: number;
  saves: number;
  foulsCommitted: number;
  foulsSuffered: number;
  yellowCards: number;
  redCards: number;
  offsides: number;
  conditionStart: number;
  conditionEnd: number;
}

export interface ManOfTheMatch {
  playerId: string;
  playerName: string;
  clubId: string;
  clubName: string;
  rating: number;
  summary: string;
}

export interface DetailedMatchResult {
  simulationId: string;
  careerId: string;
  fixtureId: string;
  competitionId: string;
  season: string;
  engineVersion: string;
  seed: number;
  inputFingerprint: string;
  status: 'COMPLETED' | 'ABANDONED';
  homeClubId: string;
  homeClubName: string;
  awayClubId: string;
  awayClubName: string;
  homeScore: number;
  awayScore: number;
  regularTimeHomeScore: number;
  regularTimeAwayScore: number;
  extraTimePlayed: boolean;
  extraTimeHomeScore?: number;
  extraTimeAwayScore?: number;
  penaltyShootoutPlayed: boolean;
  penaltyHomeScore?: number;
  penaltyAwayScore?: number;
  penaltyAttempts?: MatchPenaltyAttempt[];
  winnerClubId?: string; // clubId if decided, undefined if draw
  stats: MatchStats;
  events: DetailedMatchEvent[];
  playerPerformances: PlayerMatchPerformance[];
  manOfTheMatch?: ManOfTheMatch;
  startedAt: string;
  completedAt: string;
}

export interface MatchCompetitionRules {
  competitionId: string;
  season?: string;
  isKnockout: boolean;
  allowExtraTime: boolean;
  allowPenalties: boolean;
  maxSubstitutesBench: number;
  maxSubstitutionsRegular: number;
  maxStoppageWindowsRegular: number; // standard: 3 windows (+ halftime)
  extraTimeAdditionalSub: boolean; // standard: +1 sub in extra time
  extraTimeAdditionalWindow: boolean; // standard: +1 stoppage window in extra time
  concussionSubsAllowed?: number; // 0 by default; enabled only where competition rules permit
}
