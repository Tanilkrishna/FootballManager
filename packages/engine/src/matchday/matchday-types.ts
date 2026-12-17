import {
  Position,
  SetPieceTakers,
  TacticalSetup,
  Fixture,
  SimClub,
} from '../types/index.js';
import { Formation } from '../manager/manager-types.js';

export type PreparationStatus = 'DRAFT' | 'INCOMPLETE' | 'INVALID' | 'READY';

export interface MatchdayStarterSlot {
  slotId: string;
  assignedPosition: Position;
  sector: 'GK' | 'DEF' | 'MID' | 'ATT';
  playerId: string;
  playerName: string;
  role: string;
  condition?: number;
  overallRating?: number;
}

export interface PlayerInstruction {
  passingRisk?: 'SAFE' | 'BALANCED' | 'RISKY';
  dribbleMore?: boolean;
  shootMore?: boolean;
  crossFrom?: 'DEEP' | 'BYLINE' | 'BALANCED';
  roamFromPosition?: boolean;
  holdPosition?: boolean;
}

export interface OppositionInstruction {
  tightMarking?: boolean;
  closingDown?: 'NEVER' | 'BALANCED' | 'ALWAYS';
  tackling?: 'EASY' | 'NORMAL' | 'HARD';
  showOntoFoot?: 'LEFT' | 'RIGHT' | 'ANY';
}

export interface KeyOpponentPlayerBrief {
  id: string;
  name: string;
  position: Position;
  knownStrengths: string[];
  ratingDisplay: string; // e.g. "78-83" or "84" if scouted
  dangerLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export interface OpponentBriefing {
  opponentClubId: string;
  opponentName: string;
  opponentShortName: string;
  knowledgeLevel: number; // 0 - 100
  scoutingGrade: 'A' | 'B' | 'C' | 'D' | 'E' | 'UNSCOUTED';
  lastScoutedDate?: string | null;
  knownFormation?: Formation | 'Unknown';
  tacticalPhilosophy?: string | 'Unknown';
  pressingTendency?: string | 'Unknown';
  defensiveApproach?: string | 'Unknown';
  attackingPatterns?: string | 'Unknown';
  keyPlayers: KeyOpponentPlayerBrief[];
  strengths: string[];
  weaknesses: string[];
}

export interface AvailabilitySnapshot {
  totalSquadCount: number;
  availableCount: number;
  injuredCount: number;
  suspendedCount: number;
  unregisteredCount: number;
  fatiguedCount: number;
}

export interface ValidationCheckItem {
  id: string;
  result: 'PASS' | 'FAIL' | 'WARN';
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  message: string;
  targetId?: string;
}

export interface PreMatchValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  checks: ValidationCheckItem[];
  checkedAt: string;
  preparationVersion: number;
}

export interface MatchPreparation {
  id: string;
  careerId: string;
  fixtureId: string;
  clubId: string;
  opponentClubId: string;
  formationId: Formation;
  startingXI: MatchdayStarterSlot[];
  substitutePlayerIds: string[];
  captainId: string;
  viceCaptainId: string;
  setPieces?: SetPieceTakers;
  teamInstructions: TacticalSetup;
  playerInstructions: Record<string, PlayerInstruction>;
  oppositionInstructions: Record<string, OppositionInstruction>;
  opponentBriefing: OpponentBriefing;
  availabilitySnapshot: AvailabilitySnapshot;
  validationResults: PreMatchValidationResult;
  preparationStatus: PreparationStatus;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface MatchPreparationContext {
  fixture: Fixture;
  managedClub: SimClub;
  opponentClub: SimClub;
  isHome: boolean;
  competitionName: string;
  competitionTier?: number;
  venueName: string | null;
  maxSubstitutesBench: number;
}
