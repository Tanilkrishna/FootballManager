import {
  PostMatchConsequenceEngine,
  PlayerValuationEngine,
} from '@fbm/engine';
import type {
  ContractProposal,
  LoanRecord,
  SquadRole,
  CompetitionRegistrationRules,
  SquadRegistration,
  Position,
} from '@fbm/engine';
import { worldRepository } from '../db/client.ts';
import { CareerService } from './career.service.ts';

export interface PlayerContractRenewalStateDto {
  playerId: string;
  playerName: string;
  clubId: string;
  isLoanedIn: boolean;
  canRenew: boolean;
  blockedReason?: string;
  currentContract: {
    id: string;
    weeklyWageEur: number;
    startDate: string;
    endDate: string;
    squadRole: SquadRole;
    releaseClauseEur?: number | null;
    status: string;
  } | null;
  finances: {
    balanceEur: number;
    weeklyWageBudgetEur: number;
    committedWeeklyWagesEur: number;
    wageHeadroomEur: number;
  };
  activeProposal: ContractProposal | null;
  version: number;
}

export interface ContractRenewalActionDto {
  action: 'PROPOSE' | 'ACCEPT_COUNTER' | 'WITHDRAW' | 'FINALIZE';
  proposalId?: string;
  weeklyWageEur?: number;
  durationYears?: number;
  squadRole?: SquadRole;
  signingBonusEur?: number;
  agentFeeEur?: number;
  releaseClauseEur?: number;
  expectedVersion: number;
}

export interface RegistrationPlayerDto {
  id: string;
  name: string;
  primaryPosition: Position;
  age: number | null;
  isRegistered: boolean;
  isYouthExempt: boolean;
  isAgeVerificationRequired: boolean;
  homegrownClassification: 'CLUB_TRAINED' | 'ASSOCIATION_TRAINED' | 'NONE' | 'UNVERIFIED';
  isNonEu: boolean;
  loanStatus: 'OWNED' | 'LOANED_IN';
  overallRating: number;
}

export interface SquadRegistrationOverviewDto {
  competitionId: string;
  competitionName: string;
  season: string;
  currentDate: string;
  isRegistrationWindowOpen: boolean;
  rules: CompetitionRegistrationRules;
  currentRegistration: SquadRegistration | null;
  players: RegistrationPlayerDto[];
  version: number;
}

export class SquadOperationsService {
  /**
   * Returns current contract, wage headroom, and any active renewal proposal for an own-club player.
   */
  public static async getPlayerContractState(
    saveId: string,
    playerId: string
  ): Promise<PlayerContractRenewalStateDto> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const player = world.players.find((p) => p.id === playerId);
    if (!player) {
      throw new Error(`Player "${playerId}" not found.`);
    }
    if (player.clubId !== humanClubId) {
      throw new Error(`Unauthorized: Player "${player.name}" does not belong to your club.`);
    }

    const activeLoan = world.transferMarket.loans.getActiveLoanForPlayer(playerId);
    const isLoanedIn = Boolean(activeLoan && activeLoan.borrowingClubId === humanClubId);
    const contract = world.transferMarket.contracts.getActiveContract(playerId) ?? null;

    const rawFinances = world.transferMarket.finances.getFinances(humanClubId);
    const balanceEur = Number(rawFinances?.balanceEur ?? 0);
    const weeklyWageBudgetEur = Number(rawFinances?.weeklyWageBudgetEur ?? 0);
    const committedWeeklyWagesEur = Number(rawFinances?.committedWeeklyWagesEur ?? 0);
    const wageHeadroomEur = Math.max(0, weeklyWageBudgetEur - committedWeeklyWagesEur);

    const activeProposal =
      world.transferMarket.negotiations
        .getAllContractProposals()
        .filter((p) => p.playerId === playerId && p.clubId === humanClubId && p.isRenewal && p.status !== 'CANCELLED' && p.status !== 'COMPLETED')
        .sort((a, b) => b.id.localeCompare(a.id))[0] ?? null;

    let canRenew = true;
    let blockedReason: string | undefined;
    if (isLoanedIn) {
      canRenew = false;
      blockedReason = 'Players on loan from another club cannot have their parent contract renewed.';
    } else if (!contract) {
      canRenew = false;
      blockedReason = 'Player does not have an active contract record to renew.';
    }

    return {
      playerId: player.id,
      playerName: player.name,
      clubId: humanClubId,
      isLoanedIn,
      canRenew,
      blockedReason,
      currentContract: contract
        ? {
            id: contract.id,
            weeklyWageEur: contract.weeklyWageEur,
            startDate: contract.startDate,
            endDate: contract.endDate,
            squadRole: contract.squadRole,
            releaseClauseEur: contract.releaseClauseEur,
            status: contract.status,
          }
        : null,
      finances: {
        balanceEur,
        weeklyWageBudgetEur,
        committedWeeklyWagesEur,
        wageHeadroomEur,
      },
      activeProposal,
      version,
    };
  }

  /**
   * Executes a server-authoritative contract renewal negotiation step:
   * PROPOSE -> ACCEPT_COUNTER / WITHDRAW -> FINALIZE.
   */
  public static async handleContractRenewal(
    saveId: string,
    playerId: string,
    dto: ContractRenewalActionDto
  ): Promise<{
    proposal: ContractProposal;
    renewedContract?: {
      weeklyWageEur: number;
      endDate: string;
      squadRole: SquadRole;
    };
    version: number;
  }> {
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (dto.expectedVersion !== version) {
      throw new Error(
        `ConcurrencyConflict: Save version mismatch. Expected ${dto.expectedVersion}, got ${version}.`
      );
    }

    const humanClubId = CareerService.requireClubId(metadata);
    const humanClub = world.clubs.find((c) => c.id === humanClubId);
    if (!humanClub) {
      throw new Error(`Club "${humanClubId}" not found.`);
    }

    const player = world.players.find((p) => p.id === playerId);
    if (!player) {
      throw new Error(`Player "${playerId}" not found.`);
    }
    if (player.clubId !== humanClubId) {
      throw new Error(`Unauthorized: Player "${player.name}" does not belong to your club.`);
    }

    const activeLoan = world.transferMarket.loans.getActiveLoanForPlayer(playerId);
    if (activeLoan && activeLoan.borrowingClubId === humanClubId) {
      throw new Error('DomainValidation: Cannot renew contract of a loaned-in player.');
    }

    const contract = world.transferMarket.contracts.getActiveContract(playerId);
    if (!contract) {
      throw new Error('DomainValidation: Player has no active contract to renew.');
    }

    const market = world.transferMarket;
    const finances = market.finances.getFinances(humanClubId);
    if (!finances) {
      throw new Error(`Financial state missing for club "${humanClubId}".`);
    }
    const currentDate = world.currentDate.toISOString().split('T')[0];

    const assertFinancialAffordability = (
      proposedWeeklyWage: number,
      signingBonusEur: number,
      agentFeeEur: number
    ) => {
      const additionalWeekly = Math.max(0, proposedWeeklyWage - contract.weeklyWageEur);
      const headroom = Math.max(0, finances.weeklyWageBudgetEur - finances.committedWeeklyWagesEur);
      if (additionalWeekly > headroom) {
        throw new Error(
          `DomainValidation: Additional weekly wage (€${additionalWeekly.toLocaleString()}/wk) exceeds available wage headroom (€${headroom.toLocaleString()}/wk).`
        );
      }
      const totalUpfront = signingBonusEur + agentFeeEur;
      if (totalUpfront > finances.balanceEur) {
        throw new Error(
          `DomainValidation: Signing bonus and agent fee (€${totalUpfront.toLocaleString()}) exceed available club cash (€${finances.balanceEur.toLocaleString()}).`
        );
      }
    };

    if (dto.action === 'PROPOSE') {
      const weeklyWageEur = Number(dto.weeklyWageEur);
      const durationYears = Number(dto.durationYears);
      const signingBonusEur = Number(dto.signingBonusEur ?? 0);
      const agentFeeEur = Number(dto.agentFeeEur ?? 0);
      const squadRole = dto.squadRole ?? contract.squadRole;

      if (!Number.isFinite(weeklyWageEur) || weeklyWageEur <= 0) {
        throw new Error('DomainValidation: weeklyWageEur must be a positive number.');
      }
      if (!Number.isInteger(durationYears) || durationYears < 1 || durationYears > 5) {
        throw new Error('DomainValidation: durationYears must be an integer between 1 and 5.');
      }
      if (!Number.isFinite(signingBonusEur) || signingBonusEur < 0 || !Number.isFinite(agentFeeEur) || agentFeeEur < 0) {
        throw new Error('DomainValidation: signingBonusEur and agentFeeEur must be non-negative.');
      }

      assertFinancialAffordability(weeklyWageEur, signingBonusEur, agentFeeEur);

      // Cancel any stale open renewal proposal for this player before starting a new round
      for (const existingProp of market.negotiations.getAllContractProposals()) {
        if (
          existingProp.playerId === playerId &&
          existingProp.clubId === humanClubId &&
          existingProp.isRenewal &&
          existingProp.status !== 'COMPLETED' &&
          existingProp.status !== 'CANCELLED' &&
          existingProp.status !== 'REJECTED'
        ) {
          market.negotiations.updateContractProposalStatus(existingProp.id, 'CANCELLED', 'Superseded by new proposal');
        }
      }

      const proposal = market.negotiations.submitContractProposal(
        {
          playerId,
          clubId: humanClubId,
          weeklyWageEur: Math.round(weeklyWageEur),
          durationYears,
          squadRole,
          signingBonusEur: Math.round(signingBonusEur),
          agentFeeEur: Math.round(agentFeeEur),
          releaseClauseEur: dto.releaseClauseEur,
          isRenewal: true,
        },
        currentDate
      );

      // Documented bounded morale factor (-5% at high morale >=85, +10% at low morale <35)
      const morale =
        typeof player.morale === 'number' && Number.isFinite(player.morale)
          ? player.morale
          : PostMatchConsequenceEngine.DEFAULT_MORALE;
      const moraleMultiplier = morale < 35 ? 1.10 : morale >= 85 ? 0.95 : 1.00;
      const baseExpectation = Math.max(contract.weeklyWageEur, Number((player as any).wageWeeklyEur || 2500));
      const wageExpectation = Math.round(baseExpectation * moraleMultiplier);

      const evalRes = market.negotiations.evaluateContractProposal(
        proposal.id,
        player,
        humanClub.reputation,
        wageExpectation,
        market.contracts
      );

      const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return { proposal: evalRes.proposal, version: newVersion };
    }

    if (!dto.proposalId) {
      throw new Error('DomainValidation: proposalId is required for this renewal action.');
    }
    const proposal = market.negotiations.getContractProposal(dto.proposalId);
    if (!proposal || proposal.playerId !== playerId || proposal.clubId !== humanClubId || !proposal.isRenewal) {
      throw new Error(`Contract renewal proposal "${dto.proposalId}" not found.`);
    }

    if (dto.action === 'WITHDRAW') {
      if (proposal.status === 'COMPLETED') {
        throw new Error('DomainValidation: Cannot withdraw an already completed contract renewal.');
      }
      market.negotiations.updateContractProposalStatus(proposal.id, 'CANCELLED', 'Withdrawn by club');
      const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return { proposal, version: newVersion };
    }

    if (dto.action === 'ACCEPT_COUNTER') {
      if (proposal.status !== 'COUNTER_OFFER') {
        throw new Error(`DomainValidation: Expected COUNTER_OFFER status, got "${proposal.status}".`);
      }
      assertFinancialAffordability(
        proposal.weeklyWageEur,
        proposal.signingBonusEur ?? 0,
        proposal.agentFeeEur ?? 0
      );
      market.negotiations.updateContractProposalStatus(proposal.id, 'TERMS_AGREED');
      const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return { proposal, version: newVersion };
    }

    if (dto.action === 'FINALIZE') {
      if (proposal.status === 'COMPLETED') {
        throw new Error('DomainValidation: Contract renewal has already been finalized.');
      }
      if (proposal.status !== 'TERMS_AGREED') {
        throw new Error(`DomainValidation: Cannot finalize proposal with status "${proposal.status}".`);
      }

      const signingBonusEur = proposal.signingBonusEur ?? 0;
      const agentFeeEur = proposal.agentFeeEur ?? 0;
      assertFinancialAffordability(proposal.weeklyWageEur, signingBonusEur, agentFeeEur);

      const oldWeeklyWage = contract.weeklyWageEur;
      const renewed = market.contracts.renewContract(
        playerId,
        proposal.weeklyWageEur,
        proposal.durationYears,
        proposal.squadRole,
        currentDate,
        {
          releaseClauseEur: proposal.releaseClauseEur ?? undefined,
          appearanceBonusEur: proposal.appearanceBonusEur,
          goalBonusEur: proposal.goalBonusEur,
        }
      );

      // Update committed weekly wages and player display wage
      (player as any).wageWeeklyEur = renewed.weeklyWageEur;
      finances.committedWeeklyWagesEur = Math.max(
        0,
        finances.committedWeeklyWagesEur + (renewed.weeklyWageEur - oldWeeklyWage)
      );

      // Idempotent one-time signing bonus & agent fee deductions
      if (signingBonusEur > 0) {
        market.finances.applyCashTransaction(
          humanClubId,
          'SIGNING_BONUS',
          -signingBonusEur,
          currentDate,
          `Contract renewal signing bonus for ${player.name}`,
          `renewal_bonus_${proposal.id}`
        );
      }
      if (agentFeeEur > 0) {
        market.finances.applyCashTransaction(
          humanClubId,
          'AGENT_FEE',
          -agentFeeEur,
          currentDate,
          `Contract renewal agent fee for ${player.name}`,
          `renewal_agent_${proposal.id}`
        );
      }

      market.negotiations.updateContractProposalStatus(proposal.id, 'COMPLETED');
      world.syncClubFinancesToWorldClubs();

      const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return {
        proposal,
        renewedContract: {
          weeklyWageEur: renewed.weeklyWageEur,
          endDate: renewed.endDate,
          squadRole: renewed.squadRole,
        },
        version: newVersion,
      };
    }

    throw new Error(`DomainValidation: Unsupported renewal action "${String(dto.action)}".`);
  }

  /**
   * Recalls an active outgoing loan back to the human-controlled parent club.
   */
  public static async recallLoan(
    saveId: string,
    loanId: string,
    expectedVersion: number
  ): Promise<{ loan: LoanRecord; version: number }> {
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (expectedVersion !== version) {
      throw new Error(
        `ConcurrencyConflict: Save version mismatch. Expected ${expectedVersion}, got ${version}.`
      );
    }

    const humanClubId = CareerService.requireClubId(metadata);
    const loan = world.transferMarket.loans.getLoan(loanId);
    if (!loan || !loan.isActive) {
      throw new Error(`Active loan "${loanId}" not found.`);
    }
    if (loan.parentClubId !== humanClubId) {
      throw new Error('Unauthorized: Only the parent club can recall a loaned player.');
    }
    if (!loan.canBeRecalled) {
      throw new Error('DomainValidation: This loan agreement does not permit early recall.');
    }

    const player = world.players.find((p) => p.id === loan.playerId);
    if (!player) {
      throw new Error(`Loaned player "${loan.playerId}" not found.`);
    }

    const recalled = world.transferMarket.loans.recallLoan(
      loanId,
      player,
      world.transferMarket.finances,
      world.transferMarket.contracts
    );

    world.competitionManager.syncPlayerRosters(world.players);
    world.syncClubFinancesToWorldClubs();

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return { loan: recalled, version: newVersion };
  }

  /**
   * Returns competition-specific squad registration rules, current registration, and per-player eligibility.
   */
  public static async getRegistrationState(saveId: string): Promise<SquadRegistrationOverviewDto> {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const humanClubId = CareerService.requireClubId(metadata);
    const club = world.clubs.find((c) => c.id === humanClubId);
    if (!club) {
      throw new Error(`Club "${humanClubId}" not found.`);
    }

    const competition = world.competitions.find((c) => c.id === club.competitionId);
    const rules = world.transferMarket.registrations.getRules(club.competitionId);
    const currentDateStr = world.currentDate.toISOString().split('T')[0];
    const season = world.currentSeason;
    const isWindowOpen = world.calendar.seasonCalendar.isTransferWindowOpen(world.currentDate, season);
    const currentRegistration =
      world.transferMarket.registrations.getRegistration(club.competitionId, season, humanClubId) ?? null;

    const compCountry = rules.country || competition?.country || 'England';
    const clubPlayers = world.players.filter((p) => p.clubId === humanClubId);

    const players: RegistrationPlayerDto[] = clubPlayers.map((p) => {
      const regStatus = world.transferMarket.registrations.isPlayerEligible(
        club.competitionId,
        season,
        humanClubId,
        p,
        currentDateStr
      );
      const u21Eval = world.transferMarket.registrations.evaluateU21Exemption(p, season, rules, currentDateStr);
      const hgClass = world.transferMarket.registrations.classifyHomegrown(p, compCountry, humanClubId);
      const activeLoan = world.transferMarket.loans.getActiveLoanForPlayer(p.id);
      const loanStatus: 'OWNED' | 'LOANED_IN' =
        activeLoan && activeLoan.borrowingClubId === humanClubId ? 'LOANED_IN' : 'OWNED';

      return {
        id: p.id,
        name: p.name,
        primaryPosition: p.primaryPosition,
        age: PlayerValuationEngine.calculatePlayerAge(p, currentDateStr),
        isRegistered: regStatus.status === 'REGISTERED_SENIOR',
        isYouthExempt: u21Eval.isExempt,
        isAgeVerificationRequired: u21Eval.requiresAgeVerification,
        homegrownClassification: hgClass,
        isNonEu: world.transferMarket.registrations.isNonEuNational(p),
        loanStatus,
        overallRating: p.overallRating,
      };
    });

    return {
      competitionId: club.competitionId,
      competitionName: competition?.name || rules.competitionName || club.competitionId,
      season,
      currentDate: currentDateStr,
      isRegistrationWindowOpen: isWindowOpen,
      rules,
      currentRegistration,
      players,
      version,
    };
  }

  /**
   * Atomically validates and submits a competition squad registration list.
   */
  public static async submitRegistration(
    saveId: string,
    playerIds: string[],
    expectedVersion: number
  ): Promise<{ registration: SquadRegistration; version: number }> {
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (expectedVersion !== version) {
      throw new Error(
        `ConcurrencyConflict: Save version mismatch. Expected ${expectedVersion}, got ${version}.`
      );
    }

    const humanClubId = CareerService.requireClubId(metadata);
    const club = world.clubs.find((c) => c.id === humanClubId);
    if (!club) {
      throw new Error(`Club "${humanClubId}" not found.`);
    }

    const season = world.currentSeason;
    const currentDateStr = world.currentDate.toISOString().split('T')[0];
    const isWindowOpen = world.calendar.seasonCalendar.isTransferWindowOpen(world.currentDate, season);
    if (!isWindowOpen) {
      throw new Error('DomainValidation: Squad registration is only permitted while the registration/transfer window is open.');
    }

    if (!Array.isArray(playerIds)) {
      throw new Error('DomainValidation: playerIds must be an array.');
    }
    const uniqueIds = Array.from(new Set(playerIds));
    if (uniqueIds.length !== playerIds.length) {
      throw new Error('DomainValidation: Duplicate player entries are not permitted in squad registration.');
    }

    const clubPlayers = world.players.filter((p) => p.clubId === humanClubId);
    const clubPlayerIds = new Set(clubPlayers.map((p) => p.id));
    for (const pid of uniqueIds) {
      if (!clubPlayerIds.has(pid)) {
        throw new Error(`DomainValidation: Player "${pid}" does not belong to your club.`);
      }
    }

    const regResult = world.transferMarket.registrations.registerSquad(
      club.competitionId,
      season,
      humanClubId,
      uniqueIds,
      clubPlayers,
      currentDateStr
    );

    if (!regResult.success || !regResult.registration) {
      throw new Error(`DomainValidation: ${(regResult.errors || ['Registration rejected by competition rules.']).join('; ')}`);
    }

    // Clear stale future match preparations so unregistered players cannot remain cached in a draft/ready XI
    await worldRepository.deleteMatchPreparations(saveId);

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return { registration: regResult.registration, version: newVersion };
  }
}
