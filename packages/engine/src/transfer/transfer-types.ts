import { Position } from '../types/index.js';
import { SerializedScoutingState } from '../scouting/scouting-types.js';

export type DataSource = 'REAL_WORLD_VERIFIED' | 'SIMULATION_INITIALIZED' | 'SIMULATED_TRANSACTION';

export type SquadRole =
  | 'KEY_PLAYER'
  | 'FIRST_TEAM'
  | 'ROTATION'
  | 'BACKUP'
  | 'YOUTH_PROSPECT';

export type ContractStatus = 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'TERMINATED';

export type TransferType = 'PERMANENT' | 'LOAN' | 'FREE_TRANSFER';

export type NegotiationStatus =
  | 'OFFER_SUBMITTED'
  | 'PENDING_RESPONSE'
  | 'COUNTER_OFFER'
  | 'TERMS_AGREED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED';

export type TransactionType =
  | 'TRANSFER_FEE'
  | 'WAGE_PAYMENT'
  | 'SIGNING_BONUS'
  | 'AGENT_FEE'
  | 'LOAN_FEE'
  | 'PRIZE_MONEY'
  | 'SPONSORSHIP'
  | 'MATCHDAY_INCOME'
  | 'MISC';

export type RecruitmentPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface PlayerContract {
  id: string;
  playerId: string;
  clubId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  weeklyWageEur: number;
  squadRole: SquadRole;
  releaseClauseEur?: number | null;
  appearanceBonusEur?: number;
  goalBonusEur?: number;
  cleanSheetBonusEur?: number;
  status: ContractStatus;
  isSimulated: boolean;
  dataSource: DataSource;
  notes?: string;
}

export interface ClubFinances {
  clubId: string;
  balanceEur: number;
  transferBudgetEur: number;
  weeklyWageBudgetEur: number;
  committedWeeklyWagesEur: number;
  transferSpendingSeasonEur: number;
  transferIncomeSeasonEur: number;
  isSimulated: boolean;
  dataSource: DataSource;
}

export interface FinancialTransaction {
  id: string;
  date: string;
  clubId: string;
  type: TransactionType;
  amountEur: number; // positive = credit/income, negative = debit/expense
  counterpartyClubId?: string;
  description: string;
  referenceId?: string;
  isSimulated: boolean;
  dataSource: DataSource;
}

export interface TransferOffer {
  id: string;
  playerId: string;
  buyingClubId: string;
  sellingClubId: string;
  type: TransferType;
  offeredFeeEur: number;
  installments?: Array<{ amountEur: number; dueDate: string }>;
  performanceAddOns?: Array<{ condition: string; bonusEur: number }>;
  sellOnPercentage?: number; // 0 - 50%
  loanDurationMonths?: number;
  loanFeeEur?: number;
  loanWageContributionPct?: number; // 0 - 100%
  buyOptionEur?: number;
  status: NegotiationStatus;
  round: number; // 1, 2, 3 ...
  counterOfferFeeEur?: number;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
  isSimulated: boolean;
  dataSource: DataSource;
}

export interface ContractProposal {
  id: string;
  playerId: string;
  clubId: string;
  weeklyWageEur: number;
  durationYears: number;
  squadRole: SquadRole;
  signingBonusEur?: number;
  releaseClauseEur?: number;
  appearanceBonusEur?: number;
  goalBonusEur?: number;
  status: NegotiationStatus;
  rejectionReason?: string;
  isRenewal?: boolean;
  agentFeeEur?: number;
  createdAt: string;
  isSimulated: boolean;
  dataSource: DataSource;
}

export interface TransferRecord {
  id: string;
  playerId: string;
  playerName: string;
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  date: string;
  season: string;
  transferType: TransferType;
  feeEur: number;
  weeklyWageEur: number;
  contractYears: number;
  loanDetails?: {
    loanFeeEur: number;
    wageContributionPct: number;
    buyOptionEur?: number;
    returnDate: string;
  };
  isSimulated: boolean;
  dataSource: DataSource;
}

export interface LoanRecord {
  id: string;
  playerId: string;
  parentClubId: string;
  borrowingClubId: string;
  startDate: string;
  endDate: string;
  wageContributionPct: number;
  loanFeeEur: number;
  buyOptionEur?: number;
  canBeRecalled: boolean;
  isActive: boolean;
  isSimulated: boolean;
  dataSource: DataSource;
}

export interface ValuationBreakdown {
  playerId: string;
  estimatedMarketValueEur: number;
  sellingClubAskingPrice: number;
  buyingClubMaxOffer: number;
  playerWageExpectations: number;
  factors: {
    ovrFactor: number;
    potFactor: number;
    ageFactor: number;
    contractRemainingFactor: number;
    reputationFactor: number;
    formFactor: number;
  };
  isSimulated: boolean;
  dataSource: DataSource;
}

export interface SquadGap {
  position: Position;
  priority: RecruitmentPriority;
  currentDepth: number;
  averageOvr: number;
  reason: string;
}

export type HomegrownClassification = 'CLUB_TRAINED' | 'ASSOCIATION_TRAINED' | 'NONE' | 'UNVERIFIED';

export interface PlayerTrainingPeriod {
  clubId: string;
  clubName?: string;
  country: string;
  association: string; // e.g. "The Football Association (England)"
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  playerAgeStart?: number;
  playerAgeEnd?: number;
  monthsTrainedBetween15And21: number;
  sourceReference?: string;
  verificationStatus?: 'VERIFIED' | 'ESTIMATED' | 'UNVERIFIED';
}

export interface ScheduledInstallment {
  id: string;
  transferId: string;
  buyerClubId: string;
  sellerClubId: string;
  amountEur: number;
  dueDate: string;
  status: 'SCHEDULED' | 'PAID' | 'DEFAULTED';
}

export type RegistrationEligibilityStatus =
  | 'REGISTERED_SENIOR'
  | 'U21_EXEMPT'
  | 'UNREGISTERED_SENIOR'
  | 'AGE_VERIFICATION_REQUIRED';

export interface RecruitmentTarget {
  playerId: string;
  position: Position;
  overallRating: number;
  potentialRating: number;
  age: number | null;
  clubId?: string;
  estimatedCostEur: number;
  wageExpectationsEur: number;
  tacticalSuitability: number; // 0 - 100
  overallSuitabilityScore: number; // 0 - 100
  priority: RecruitmentPriority;
  targetType?: 'PERMANENT' | 'LOAN';
}

export interface CompetitionRegistrationRules {
  competitionId: string;
  competitionName?: string;
  country?: string;
  maxSquadSize: number; // e.g. 25
  minHomegrownPlayers: number; // e.g. 8 total
  minClubTrained?: number; // e.g. 4 for UEFA / Serie A
  minAssociationTrained?: number; // e.g. 4 for UEFA / Serie A
  under21Exempt: boolean; // Under 21 players do not count against senior squad limit
  foreignPlayerLimit?: number; // Non-EU limit, e.g. 3 for La Liga, 4 for Ligue 1
  minGoalkeepers?: number; // e.g. 2 for UEFA
  registrationWindows: Array<{ startDate: string; endDate: string }>;
  maxBenchSubstitutes?: number;
}

export interface OverrideAuditEntry {
  timestamp: string;
  action: 'CREATED' | 'AMENDED' | 'VERIFIED' | 'REVOKED';
  actor: string;
  details: string;
}

export interface AgeVerificationOverrideRecord {
  id?: string;
  playerId: string;
  competitionId: string;
  season: string;
  clubId?: string;
  authorizedBy: string; // Official authority, e.g. "FA Regulatory Commission", "Competition Governance Board"
  authorizedDate: string; // YYYY-MM-DD
  reason: string;
  documentReference: string;
  verifiedBirthDate?: string;
  verifiedAge?: number;
  verifiedAgeBracket?: 'SENIOR' | 'U21_ELIGIBLE';
  previousOverrideId?: string | null;
  signatureHash?: string;
  auditLog?: OverrideAuditEntry[];
}

export interface SquadRegistration {
  competitionId: string;
  season: string;
  clubId: string;
  registeredPlayerIds: string[];
  under21PlayerIds: string[];
  homegrownPlayerIds: string[];
  clubTrainedPlayerIds?: string[];
  associationTrainedPlayerIds?: string[];
  foreignPlayerIds?: string[];
  unverifiedPlayerIds?: string[]; // Players with unknown DOB / AGE_VERIFICATION_REQUIRED
  ageVerificationOverrides?: AgeVerificationOverrideRecord[];
  updatedAt: string;
}

export interface SerializedTransferMarketState {
  finances: ClubFinances[];
  transactions: FinancialTransaction[];
  contracts: PlayerContract[];
  activeOffers: TransferOffer[];
  activeContractProposals: ContractProposal[];
  completedTransfers: TransferRecord[];
  activeLoans: LoanRecord[];
  registrations: SquadRegistration[];
  installments?: ScheduledInstallment[];
  scouting?: SerializedScoutingState;
  txCounter?: number;
  transferListedPlayerIds?: string[];
}
