import { PlayerAttributes, Position } from '../types/index.js';
import { DataSource } from '../transfer/transfer-types.js';

export type ClubStaffRole =
  | 'ASSISTANT_MANAGER'
  | 'FIRST_TEAM_COACH'
  | 'GK_COACH'
  | 'FITNESS_COACH'
  | 'YOUTH_COACH'
  | 'HEAD_PHYSIO'
  | 'SPORTS_SCIENTIST'
  | 'PERFORMANCE_ANALYST';

export interface ClubStaffAttributes {
  coachingTechnical: number; // 1 - 100
  coachingTactical: number; // 1 - 100
  coachingFitness: number; // 1 - 100
  coachingGoalkeeping: number; // 1 - 100
  coachingYouth: number; // 1 - 100
  medicalCare: number; // 1 - 100
  tacticalAnalysis: number; // 1 - 100
  manManagement: number; // 1 - 100
}

export interface ClubStaffMember {
  id: string;
  clubId: string | null; // null = free agent candidate
  role: ClubStaffRole;
  name: string;
  nationality: string;
  age: number;
  weeklyWageEur: number;
  contractStartDate: string | null; // YYYY-MM-DD
  contractEndDate: string | null; // YYYY-MM-DD
  status: 'ACTIVE' | 'FREE_AGENT' | 'TERMINATED';
  attributes: ClubStaffAttributes;
  assignment: string; // e.g., 'FIRST_TEAM', 'YOUTH_SQUAD', 'MEDICAL_DEPT'
  isGeneratedStaff: true;
  provenance: 'SIMULATION_GENERATED_STAFF';
}

export interface StaffEffectSummary {
  trainingTechnicalBonusPct: number; // 0 - 20
  trainingTacticalBonusPct: number; // 0 - 20
  trainingPhysicalBonusPct: number; // 0 - 20
  trainingGkBonusPct: number; // 0 - 20
  tacticalFamiliarityBonusPct: number; // 0 - 20
  dailyRecoveryBonusPct: number; // 0 - 15
  injuryRecoveryReductionPct: number; // 0 - 15
  youthIntakeQualityBonusPct: number; // 0 - 15
  matchPrepInsightLevel: number; // 0 - 100
}

export type TrainingSessionType =
  | 'TACTICAL'
  | 'TECHNICAL'
  | 'PHYSICAL'
  | 'GOALKEEPING'
  | 'RECOVERY'
  | 'REST'
  | 'MATCH_PREP';

export type TrainingIntensity = 'LIGHT' | 'NORMAL' | 'INTENSE';

export type IndividualFocusCategory =
  | 'BALANCED'
  | 'ATTACKING'
  | 'PLAYMAKING'
  | 'DEFENDING'
  | 'PHYSICAL'
  | 'GOALKEEPING';

export interface WeeklyTrainingSchedule {
  monday: TrainingSessionType;
  tuesday: TrainingSessionType;
  wednesday: TrainingSessionType;
  thursday: TrainingSessionType;
  friday: TrainingSessionType;
  saturday: TrainingSessionType;
  sunday: TrainingSessionType;
  intensity: TrainingIntensity;
}

export interface PlayerTrainingPlan {
  playerId: string;
  focus: IndividualFocusCategory;
  intensity: TrainingIntensity;
  lastTrainedDate?: string;
}

export interface ClubTrainingState {
  clubId: string;
  schedule: WeeklyTrainingSchedule;
  tacticalFamiliarity: number; // 0 - 100
  playerPlans: Record<string, PlayerTrainingPlan>;
  lastProcessedDate: string | null; // YYYY-MM-DD high-water mark
}

export interface AcademyTrainingHistoryEntry {
  clubId: string;
  season: string;
  startDate: string;
  endDate: string;
  weeksTrained: number;
}

export interface AcademyPlayer {
  id: string; // Preserved verbatim on promotion to SimPlayer
  clubId: string;
  name: string;
  dateOfBirth: string; // YYYY-MM-DD
  nationality: string;
  primaryPosition: Position;
  overallRating: number;
  potentialRating: number;
  attributes: PlayerAttributes;
  intakeSeason: string;
  joinedDate: string; // YYYY-MM-DD
  weeklyWageEur: number;
  contractEndDate: string; // YYYY-MM-DD
  focus: IndividualFocusCategory;
  progressionXp: number;
  trainingHistory: AcademyTrainingHistoryEntry[];
  developmentHistory: Array<{ date: string; ovr: number; note: string }>;
  injuryHistory: Array<{ date: string; description: string; days: number }>;
  status: 'ACTIVE' | 'PROMOTED' | 'RELEASED' | 'AGED_OUT';
  promotedDate?: string;
  isSynthetic: true;
  provenance: 'SIMULATION_GENERATED_YOUTH';
}

export interface ClubAcademyState {
  clubId: string;
  players: AcademyPlayer[];
  intakeSeasons: string[]; // Seasons for which intake has already run
}

export type FacilityType =
  | 'TRAINING'
  | 'YOUTH_FACILITIES'
  | 'YOUTH_RECRUITMENT'
  | 'MEDICAL'
  | 'ANALYSIS'
  | 'SCOUTING_NETWORK'
  | 'STADIUM_EXPANSION';

export interface FacilityUpgradeProject {
  id: string;
  clubId: string;
  facilityType: FacilityType;
  fromLevel: number;
  toLevel: number;
  addedSeats?: number;
  constructionCapacityPenalty?: number;
  costEur: number;
  startDate: string; // YYYY-MM-DD
  completionDate: string; // YYYY-MM-DD
  status: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  isSimulated: true;
  dataSource: DataSource;
}

export interface ClubInfrastructureState {
  clubId: string;
  // Seeded from verified Club DB columns when present
  trainingFacilities: number; // 1 - 100
  youthFacilities: number; // 1 - 100
  // Simulation-initialized organizational ratings
  youthRecruitment: number; // 1 - 100
  medicalFacilities: number; // 1 - 100
  analysisFacilities: number; // 1 - 100
  scoutingNetworkLevel: number; // 1 - 100
  staffCapacityBonus: number; // Extra staff slots approved by board
  activeProjects: FacilityUpgradeProject[];
  completedProjects: FacilityUpgradeProject[];
}

export interface StadiumOperationsState {
  clubId: string;
  baseCapacity: number; // Preserved from verified Stadium.capacity
  completedExpansionSeats: number;
  constructionCapacityPenalty: number;
  ticketPriceEur: number;
  seasonTicketHolders: number;
  seasonTicketPriceEur: number;
  awaySharePct: number; // e.g. 0.05 (5% competition/away share)
  complimentaryPct: number; // e.g. 0.02 (2% complimentary)
}

export interface SeasonTicketAttendanceBreakdown {
  fixtureId: string;
  effectiveAvailableCapacity: number;
  totalAttendance: number;
  seasonTicketHoldersAttending: number;
  individualPayingSpectators: number;
  complimentaryAdmissions: number;
  unusedCapacity: number;
  grossIndividualTicketRevenueEur: number;
  awayShareEur: number;
  netMatchdayTicketRevenueEur: number;
}

export type BoardRequestType =
  | 'INCREASE_TRANSFER_BUDGET'
  | 'INCREASE_WAGE_BUDGET'
  | 'EXPAND_STAFF_CAPACITY'
  | 'UPGRADE_FACILITY'
  | 'EXPAND_STADIUM';

export type BoardRequestStatus = 'APPROVED' | 'REJECTED';

export interface BoardRequest {
  id: string;
  clubId: string;
  type: BoardRequestType;
  facilityType?: FacilityType;
  requestedAmountEur?: number;
  requestedLevels?: number;
  requestedSeats?: number;
  requestedDate: string;
  status: BoardRequestStatus;
  reason: string;
  projectId?: string;
}

export type FinancialRiskLevel =
  | 'HEALTHY'
  | 'STABLE'
  | 'TIGHT_CASHFLOW'
  | 'SUSTAINABILITY_WATCH'
  | 'INSOLVENT';

export interface CashFlowForecast {
  clubId: string;
  horizonDays: number;
  currentCashEur: number;
  contractuallyCommittedIncomeEur: number;
  contractuallyCommittedExpensesEur: number;
  estimatedFutureIncomeEur: number;
  contingentFutureExpensesEur: number;
  projectedEndCashEur: number;
  riskLevel: FinancialRiskLevel;
  warnings: string[];
}

export interface FinancialPolicyAssessment {
  clubId: string;
  competitionId: string;
  season: string;
  category: 'VERIFIED_COMPETITION_REGULATION' | 'SIMULATION_FINANCIAL_POLICY';
  label: string;
  description: string;
  totalPersonnelAnnualEur: number;
  projectedAnnualRevenueEur: number;
  personnelToRevenueRatio: number;
  maxRecommendedRatio: number;
  compliant: boolean;
  enforcementAction: 'NONE' | 'BOARD_WARNING' | 'BUDGET_FREEZE';
  unsupportedProvisionsNote: string;
}

export interface ClubFinancialProfile {
  clubId: string;
  sponsorshipAnnualEur: number;
  broadcastingAnnualEur: number;
  debtBalanceEur: number;
  debtWeeklyRepaymentEur: number;
  managerAndStaffWeeklyWagesEur: number;
  isSimulated: true;
  dataSource: 'SIMULATION_INITIALIZED';
}

export interface AbandonedKnockoutResolution {
  fixtureId: string;
  competitionId: string;
  season: string;
  round: number;
  decision: 'REPLAY' | 'RESCHEDULE' | 'ADMINISTRATIVE_DECISION';
  provenance: 'COMPETITION_RULES' | 'SIMULATED_ADMINISTRATIVE_POLICY';
  reason: string;
  winnerClubId?: string;
  replacementFixtureId?: string;
  resolvedAtDate: string;
}

export interface OrgEventIdempotencyLedger {
  // Durable high-water marks & compact non-pruned key sets for exact-once processing
  processedGateFixtureIds: string[];
  processedSeasonTicketKeys: string[]; // `${clubId}_${season}`
  processedSponsorshipKeys: string[]; // `${clubId}_${YYYY-MM}`
  processedBroadcastKeys: string[]; // `${clubId}_${YYYY-MM}`
  processedMaintenanceKeys: string[]; // `${clubId}_${YYYY-MM}`
  processedStaffPayrollWeeks: string[]; // `${clubId}_w${weekBucket}`
  processedPlayerPayrollWeeks?: string[]; // `${clubId}_w${weekBucket}`
  processedBudgetReviewMonths?: string[]; // `${clubId}_${YYYY-MM}`
  processedDebtWeeks: string[]; // `${clubId}_w${weekBucket}`
  processedProjectCompletionIds: string[];
  processedAiOpsMonths: string[]; // `${YYYY-MM}`
}

export interface SerializedClubOrgState {
  version: '1.0';
  financialProfilesByClub: Record<string, ClubFinancialProfile>;
  staffByClub: Record<string, ClubStaffMember[]>;
  freeAgentStaff: ClubStaffMember[];
  trainingByClub: Record<string, ClubTrainingState>;
  academyByClub: Record<string, ClubAcademyState>;
  infrastructureByClub: Record<string, ClubInfrastructureState>;
  stadiumOpsByClub: Record<string, StadiumOperationsState>;
  boardRequests: BoardRequest[];
  abandonedResolutions: AbandonedKnockoutResolution[];
  idempotency: OrgEventIdempotencyLedger;
}
