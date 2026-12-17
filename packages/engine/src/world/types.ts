import {
  Fixture,
  SimClub,
  SimCompetition,
  SimPlayer,
  StandingEntry,
  TeamLineup,
} from '../types/index.js';
import { WorldCalendarState } from '../calendar/types.js';
import { PromotionRelegationTransition } from '../competition/types.js';
import { SerializedManagerData } from '../manager/manager-types.js';
import { AIManager } from '../manager/ai-manager.js';
import { SerializedTransferMarketState } from '../transfer/transfer-types.js';
import { SerializedCareerManagementState } from '../career/career-types.js';
import { SerializedClubOrgState } from '../club/club-org-types.js';

export interface ArchivedFixtureEventRecord {
  fixtureId: string;
  competitionId: string;
  season: string;
  scheduledDate: string;
  homeClubId: string;
  awayClubId: string;
  homeScore: number | null;
  awayScore: number | null;
  matchEventsJson: string;
}

export interface ArchivedManagerLogEntry {
  managerId: string;
  clubId: string;
  seqIndex: number;
  entryText: string;
}

export interface ArchivedTransactionRecord {
  txId: string;
  clubId: string;
  txType: string;
  amountEur: number;
  txDate: string;
  season?: string;
  description: string;
  referenceId?: string;
  payloadJson: string;
}

export type ArchivedPlayerRecordType = 'RETIRED_PLAYER' | 'ACADEMY_GRADUATE' | 'ACADEMY_RELEASED';

export interface ArchivedPlayerRecord {
  playerId: string;
  recordType: ArchivedPlayerRecordType;
  name: string;
  clubId?: string | null;
  primaryPosition: string;
  overallRating: number;
  potentialRating: number;
  dateOfBirth?: string | null;
  nationality?: string | null;
  retiredAt?: string | null;
  promotedDate?: string | null;
  payloadJson: string;
}

export interface ArchivedFinancialIdempotencyRecord {
  eventCategory: string;
  eventKey: string;
  clubId: string;
  txId?: string | null;
  amountEur: number;
}

export interface WorldArchiveDelta {
  fixtureEvents: ArchivedFixtureEventRecord[];
  managerLogs: ArchivedManagerLogEntry[];
  transactions: ArchivedTransactionRecord[];
  players?: ArchivedPlayerRecord[];
  financialIdempotency?: ArchivedFinancialIdempotencyRecord[];
}

export interface ArchiveManifest {
  formatVersion: '2.0.0';
  archivedFixtureEventsCount: number;
  archivedManagerLogsCount: number;
  archivedTransactionsCount: number;
  archivedPlayersCount?: number;
  archivedIdempotencyCount?: number;
  lastArchivedAt: string;
}

export interface SerializedWorldState {
  version: string;
  seed: number;
  calendar: WorldCalendarState;
  competitions: SimCompetition[];
  clubs: SimClub[];
  players: SimPlayer[];
  fixtures: Fixture[];
  standingsByCompetition: Record<string, StandingEntry[]>;
  completedTransitions?: PromotionRelegationTransition[];
  completedSeasonTransitions?: string[];
  savedAt: string;
  managers?: SerializedManagerData[];
  humanClubs?: string[];
  humanLineups?: Record<string, TeamLineup>;
  transferMarket?: SerializedTransferMarketState;
  careerState?: SerializedCareerManagementState;
  clubOrgState?: SerializedClubOrgState;
  archiveManifest?: ArchiveManifest;
}

export interface IWorldStorageAdapter {
  save(state: SerializedWorldState): Promise<void>;
  load(): Promise<SerializedWorldState | null>;
}

export type WorldInitializationProfile = 'minimal' | 'autonomous' | 'career';

export interface FootballWorldOptions {
  seed?: number;
  initialDate?: Date;
  initialSeason?: string;
  storageAdapter?: IWorldStorageAdapter;
  managers?: AIManager[];
  humanClubs?: string[];
  initializationProfile?: WorldInitializationProfile;
  allowSyntheticMatchdayFallback?: boolean;
}
