import type { DataSource } from '../transfer/transfer-types.js';
import type { Formation, TacticalPhilosophy } from '../manager/manager-types.js';
import type { ClubDynamicsState } from '../dynamics/types.js';
import type { ManagerPlayerRelationship, PlayerPromise } from '../promises/types.js';
import type { DifficultyLevel } from './difficulty-config.js';

export type EmploymentStatus = 'EMPLOYED' | 'UNEMPLOYED' | 'RETIRED';

export type JobSecurityStatus = 'SECURE' | 'UNDER_REVIEW' | 'UNDER_PRESSURE' | 'AT_RISK';

export type ExitReason =
  | 'RESIGNED'
  | 'DISMISSED'
  | 'CONTRACT_EXPIRED'
  | 'HIRED_AWAY'
  | 'RETIRED'
  | 'MUTUAL_TERMINATION';

export type ObjectiveCategory =
  | 'LEAGUE'
  | 'DOMESTIC_CUP'
  | 'CONTINENTAL'
  | 'FINANCIAL'
  | 'YOUTH_SQUAD'
  | 'STRATEGIC'
  | 'TRANSFER_POLICY'
  | 'CLUB_REPUTATION';

export type ObjectivePriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type ObjectiveStatus =
  | 'IN_PROGRESS'
  | 'ON_TRACK'
  | 'AT_RISK'
  | 'ACHIEVED'
  | 'FAILED'
  | 'NOT_APPLICABLE';

export interface ManagerReputationBreakdown {
  clubStanding: number;          // 1 - 99
  domesticReputation: number;    // 1 - 99
  continentalReputation: number; // 1 - 99
  lastUpdatedDate: string;
}

export interface HumanManagerIdentity {
  id: string;
  name: string;
  nationality: string;
  birthDate: string;
  age: number;
  experienceYears: number;
  reputation: number; // 0 - 100
  reputationBreakdown?: ManagerReputationBreakdown;
  tacticalPhilosophy: TacticalPhilosophy;
  preferredFormations: Formation[];
  employmentStatus: EmploymentStatus;
  currentClubId: string | null;
  jobSecurity: JobSecurityStatus | null;
  retiredAt: string | null;
  isSimulated: boolean;
  dataSource: DataSource;
}

export type ManagerContractStatus = 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'TERMINATED';

export interface ManagerContract {
  id: string;
  managerId: string;
  clubId: string;
  startDate: string;
  endDate: string;
  weeklyWageEur: number;
  signingBonusEur: number;
  compensationPct: number; // e.g., 0.5 (50% of remaining contract)
  maxCompensationWeeks: number; // e.g., 26 weeks
  status: ManagerContractStatus;
  terminationReason?: ExitReason;
  terminatedAt?: string;
  unpaidSeveranceEur?: number;
  renewalCount: number;
  isSimulated: boolean;
  dataSource: DataSource;
}

export interface BoardObjective {
  id: string;
  stintId: string;
  clubId: string;
  season: string;
  category: ObjectiveCategory;
  description: string;
  priority: ObjectivePriority;
  targetValue: number;
  currentValue: number;
  evaluationPeriod: 'MONTHLY' | 'SEASONAL';
  status: ObjectiveStatus;
  isSimulated: boolean;
  dataSource: DataSource;
}

export interface BoardEvaluationWeights {
  LEAGUE: number;       // 0.35
  RECENT_FORM: number;  // 0.15
  FINANCIAL: number;    // 0.20
  CUP_CONTINENTAL: number; // 0.15
  YOUTH_SQUAD: number;  // 0.10
  STRATEGIC: number;    // 0.05
}

export interface BoardEvaluationRecord {
  evaluationId: string;
  stintId: string;
  clubId: string;
  date: string;
  type: 'MONTHLY' | 'SEASONAL';
  previousConfidence: number;
  newConfidence: number;
  delta: number;
  categoryScores: Record<string, number>;
  appliedWeights: Record<string, number>;
  jobSecurityAfter: JobSecurityStatus | null;
  summary: string;
}

export interface BoardRenewalOffer {
  id: string;
  stintId: string;
  clubId: string;
  offeredDate: string;
  expiresDate: string;
  weeklyWageEur: number;
  durationYears: number;
  signingBonusEur: number;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'COUNTERED';
  counterRoundsUsed: number;
  maxCounterRounds: number;
  rejectionReason?: string;
}

export interface BoardState {
  stintId: string;
  clubId: string;
  confidence: number; // 0 - 100
  matchesEvaluatedInStint: number;
  objectives: BoardObjective[];
  evaluations: BoardEvaluationRecord[];
  completedEvaluationIds: string[];
  pendingRenewalOffer: BoardRenewalOffer | null;
  lastWarningConfidence?: number;
  supporterConfidence?: number; // 0 - 100
  supporterReasons?: Array<{ eventKey: string; date: string; reason: string; delta: number }>;
  processedSupporterEventKeys?: string[];
}

export interface AIManagerEmployment {
  managerId: string;
  clubId: string;
  name: string;
  nationality: string;
  reputation: number;
  contractStartDate: string;
  contractEndDate: string;
  weeklyWageEur: number;
  confidence: number;
  isCaretaker: boolean;
  isSimulated: boolean;
  dataSource: DataSource;
}

export type JobVacancyStatus = 'OPEN' | 'INTERVIEWING' | 'FILLED' | 'CLOSED';

export type JobApplicationStatus =
  | 'APPLIED'
  | 'UNDER_REVIEW'
  | 'SHORTLISTED'
  | 'INTERVIEW_SCHEDULED'
  | 'OFFERED'
  | 'NEGOTIATING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'EXPIRED';

export type JobOfferStatus = 'PENDING' | 'NEGOTIATING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED';

export interface ManagerJobVacancy {
  id: string;
  clubId: string;
  clubName: string;
  competitionId: string;
  competitionName: string;
  clubReputation: number;
  minReputation: number;
  offeredWeeklyWageMin: number;
  offeredWeeklyWageMax: number;
  reason: 'SACKED' | 'CONTRACT_EXPIRED' | 'RETIRED' | 'RESIGNED' | 'HIRED_AWAY';
  openedDate: string;
  status: JobVacancyStatus;
  filledByManagerId?: string;
  filledDate?: string;
}

export interface JobApplication {
  id: string;
  vacancyId: string;
  clubId: string;
  managerId: string;
  appliedDate: string;
  status: JobApplicationStatus;
  suitabilityScore: number;
  interviewDate?: string;
  interviewSummary?: string;
  rejectionReason?: string;
}

export interface ManagerJobOffer {
  id: string;
  vacancyId: string;
  applicationId: string;
  clubId: string;
  clubName: string;
  offeredDate: string;
  expiresDate: string;
  weeklyWageEur: number;
  durationYears: number;
  signingBonusEur: number;
  compensationPct: number;
  maxCompensationWeeks: number;
  status: JobOfferStatus;
  counterRoundsUsed: number;
  maxCounterRounds: number;
  rejectionReason?: string;
}

export interface CareerHistoryEntry {
  stintId: string;
  managerId: string;
  clubId: string;
  clubName: string;
  competitionId: string;
  startDate: string;
  endDate: string | null;
  exitReason: ExitReason | null;
  contractId: string;
  matchesManaged: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  trophiesWon: string[];
  promotions: number;
  relegations: number;
  recordedMatchIds: string[];
}

export interface CareerAchievement {
  id: string;
  stintId: string;
  clubId: string;
  season: string;
  date: string;
  type: 'TROPHY' | 'PROMOTION' | 'RELEGATION' | 'MILESTONE';
  title: string;
  competitionId?: string;
}

export type InboxMessageCategory =
  | 'APPOINTMENT'
  | 'BOARD_OBJECTIVES'
  | 'BOARD_EVALUATION'
  | 'PERFORMANCE_WARNING'
  | 'BOARD_REVIEW'
  | 'CONTRACT_EXPIRY'
  | 'RENEWAL_OFFER'
  | 'DISMISSAL'
  | 'RESIGNATION'
  | 'JOB_VACANCY'
  | 'INTERVIEW_INVITATION'
  | 'JOB_OFFER'
  | 'OFFER_EXPIRED'
  | 'ACHIEVEMENT'
  | 'RETIREMENT'
  | 'TRANSFER_OFFER'
  | 'LOAN_OFFER'
  | 'CONTRACT_NEGOTIATION'
  | 'BOARD_DECISION'
  | 'PLAYER_COMPLAINT'
  | 'PROMISE_UPDATE';

export type InboxActionStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'COUNTERED'
  | 'EXPIRED'
  | 'RESOLVED';

export type InboxDecisionType =
  | 'TRANSFER_INCOMING'
  | 'TRANSFER_COUNTER'
  | 'LOAN_INCOMING'
  | 'LOAN_COUNTER'
  | 'PLAYER_CONTRACT_RENEWAL'
  | 'MANAGER_RENEWAL'
  | 'JOB_OFFER'
  | 'BOARD_DECISION'
  | 'PLAYER_COMPLAINT';

export type InboxMessagePriority = 'INFO' | 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export interface CareerInboxMessage {
  id: string;
  eventKey: string;
  category: InboxMessageCategory;
  date: string;
  title: string;
  content: string;
  read: boolean;
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, unknown>;
  priority?: InboxMessagePriority;
  decisionType?: InboxDecisionType;
  operationId?: string;
  actionStatus?: InboxActionStatus;
  mandatory?: boolean;
  deadlineDate?: string;
  resolvedAt?: string;
  resolvedAction?: string;
}

export interface FinancialObligationRecord {
  id: string;
  clubId: string;
  managerId: string;
  amountEur: number;
  reason: string;
  date: string;
}

export interface SerializedCareerManagementState {
  schemaVersion: number;
  humanManager: HumanManagerIdentity;
  activeContract: ManagerContract | null;
  contractHistory: ManagerContract[];
  boardState: BoardState | null;
  aiEmployments: Record<string, AIManagerEmployment>;
  jobMarket: {
    vacancies: ManagerJobVacancy[];
    applications: JobApplication[];
    offers: ManagerJobOffer[];
    lastVacancyCheckMonth?: string;
  };
  careerHistory: CareerHistoryEntry[];
  achievements: CareerAchievement[];
  inbox: CareerInboxMessage[];
  processedPayrollWeeks: string[];
  processedEventKeys: string[];
  outstandingObligations: FinancialObligationRecord[];
  clubDynamics?: Record<string, ClubDynamicsState>;
  promises?: PlayerPromise[];
  relationships?: Record<string, ManagerPlayerRelationship>;
  difficulty?: DifficultyLevel;
}
