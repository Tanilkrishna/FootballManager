import { Position } from '../types/index.js';
import type { VisiblePersonalitySummary } from '../personality/types.js';

export type ScoutingAssignmentType = 'PLAYER' | 'REGION' | 'COMPETITION';
export type ScoutingAssignmentStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type ScoutRecommendation = 'SIGN' | 'CONSIDER' | 'MONITOR' | 'AVOID';
export type ShortlistPriority = 'HIGH' | 'MEDIUM' | 'LOW';

export interface Scout {
  id: string;
  name: string;
  clubId: string;
  judgingAbility: number; // 1 - 100
  judgingPotential: number; // 1 - 100
  adaptability: number; // 1 - 100
  nationality: string;
  salaryWeeklyEur: number;
  activeAssignmentId?: string | null;
  isGeneratedStaff?: boolean;
  provenance?: 'SIMULATION_GENERATED_STAFF';
}

export interface ScoutingAssignment {
  id: string;
  scoutId: string;
  clubId: string;
  type: ScoutingAssignmentType;
  targetPlayerId?: string;
  targetRegion?: string;
  targetCompetitionId?: string;
  targetPosition?: Position;
  startDate: string; // YYYY-MM-DD
  durationDays: number;
  daysCompleted: number;
  status: ScoutingAssignmentStatus;
}

export interface ScoutingKnowledge {
  playerId: string;
  clubId: string;
  knowledgeLevel: number; // 0 - 100%
  lastScoutedDate: string;
  scoutId?: string;
  pros: string[];
  cons: string[];
  recommendation?: ScoutRecommendation;
}

export interface ShortlistEntry {
  id: string;
  clubId: string;
  playerId: string;
  addedDate: string;
  priority: ShortlistPriority;
  notes?: string;
}

export interface SerializedScoutingState {
  scouts: Scout[];
  assignments: ScoutingAssignment[];
  knowledge: ScoutingKnowledge[];
  shortlists: ShortlistEntry[];
}

export interface AttributeRange {
  min: number;
  max: number;
}

/**
 * Server-authoritative masked player profile for fog of war.
 * When knowledgeLevel < 100 and player is not at user's club,
 * exact 1-100 attributes MUST NOT be present in this object.
 */
export interface MaskedPlayerProfile {
  id: string;
  name: string;
  clubId?: string;
  clubName: string;
  primaryPosition: Position;
  secondaryPositions: Position[];
  nationality: string;
  birthDate: string | null;
  age: number | null;
  knowledgeLevel: number; // 0 - 100
  isFullyScouted: boolean;
  isOwnPlayer: boolean;

  // Masked or Exact Ratings
  overallRating: number | null; // null when not fully scouted
  potentialRating: number | null; // null when not fully scouted
  overallRatingRange: AttributeRange; // always present (e.g. 75-83 or 79-79)
  potentialRatingRange: AttributeRange; // always present

  // Market value estimate range
  estimatedMarketValueRangeEur: {
    min: number;
    max: number;
  };

  // Attributes: when fully scouted (100%), exact numbers are returned.
  // When knowledgeLevel < 100%, exact numbers are undefined and only ranges are provided.
  exactAttributes?: Record<string, number>;
  attributeRanges?: Record<string, AttributeRange>;

  // Personality / hidden traits are completely omitted when knowledgeLevel < 80
  coachReport?: {
    pros: string[];
    cons: string[];
    recommendation?: ScoutRecommendation;
    personalityTraits?: Record<string, number>;
  };
  personalitySummary?: VisiblePersonalitySummary;

  scoutingInfo?: {
    lastScoutedDate?: string;
    assignedScoutName?: string;
    assignmentProgressDays?: number;
    assignmentTotalDays?: number;
  };
}
