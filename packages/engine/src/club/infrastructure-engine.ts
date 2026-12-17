import { SimClub } from '../types/index.js';
import { FinancialEngine } from '../transfer/financial-engine.js';
import { BoardState, CareerInboxMessage, FinancialObligationRecord } from '../career/career-types.js';
import { InboxEngine } from '../career/inbox-engine.js';
import {
  BoardRequest,
  BoardRequestType,
  ClubFinancialProfile,
  ClubInfrastructureState,
  ClubStaffMember,
  FacilityType,
  FacilityUpgradeProject,
  OrgEventIdempotencyLedger,
  StadiumOperationsState,
} from './club-org-types.js';
import { StaffEngine } from './staff-engine.js';

export class InfrastructureEngine {
  public static getEffectiveStadiumCapacity(stadiumOps: StadiumOperationsState): number {
    return Math.max(
      0,
      stadiumOps.baseCapacity +
        stadiumOps.completedExpansionSeats -
        stadiumOps.constructionCapacityPenalty
    );
  }

  public static getFacilityLevel(infra: ClubInfrastructureState, type: FacilityType): number {
    switch (type) {
      case 'TRAINING':
        return infra.trainingFacilities;
      case 'YOUTH_FACILITIES':
        return infra.youthFacilities;
      case 'YOUTH_RECRUITMENT':
        return infra.youthRecruitment;
      case 'MEDICAL':
        return infra.medicalFacilities;
      case 'ANALYSIS':
        return infra.analysisFacilities;
      case 'SCOUTING_NETWORK':
        return infra.scoutingNetworkLevel;
      case 'STADIUM_EXPANSION':
        return 0;
    }
  }

  public static setFacilityLevel(infra: ClubInfrastructureState, type: FacilityType, level: number): void {
    const clamped = Math.max(1, Math.min(100, Math.round(level)));
    switch (type) {
      case 'TRAINING':
        infra.trainingFacilities = clamped;
        break;
      case 'YOUTH_FACILITIES':
        infra.youthFacilities = clamped;
        break;
      case 'YOUTH_RECRUITMENT':
        infra.youthRecruitment = clamped;
        break;
      case 'MEDICAL':
        infra.medicalFacilities = clamped;
        break;
      case 'ANALYSIS':
        infra.analysisFacilities = clamped;
        break;
      case 'SCOUTING_NETWORK':
        infra.scoutingNetworkLevel = clamped;
        break;
      case 'STADIUM_EXPANSION':
        break;
    }
  }

  public static estimateFacilityUpgradeCost(currentLevel: number, levels: number = 5): number {
    const target = Math.min(100, currentLevel + levels);
    const delta = Math.max(1, target - currentLevel);
    return Math.round((currentLevel * 28000 + 250000) * (delta / 5));
  }

  public static estimateStadiumExpansionCost(seats: number): number {
    return Math.round(seats * 1800);
  }

  public static submitBoardRequest(params: {
    club: SimClub;
    type: BoardRequestType;
    facilityType?: FacilityType;
    requestedAmountEur?: number;
    requestedLevels?: number;
    requestedSeats?: number;
    currentDate: string;
    infra: ClubInfrastructureState;
    stadiumOps: StadiumOperationsState;
    financialEngine: FinancialEngine;
    boardState: BoardState | null;
    obligations: FinancialObligationRecord[];
    existingRequests: BoardRequest[];
  }): BoardRequest {
    const {
      club,
      type,
      facilityType,
      requestedAmountEur,
      requestedLevels = 5,
      requestedSeats = 2500,
      currentDate,
      infra,
      stadiumOps,
      financialEngine,
      boardState,
      obligations,
      existingRequests,
    } = params;

    const fin = financialEngine.getFinances(club.id);
    const cash = fin?.balanceEur ?? 0;
    const confidence = boardState?.confidence ?? 60;
    const pendingObs = obligations
      .filter((o) => o.clubId === club.id && o.amountEur > 0)
      .reduce((sum, o) => sum + o.amountEur, 0);

    const requestId = `breq_${club.id}_${existingRequests.length + 1}_${currentDate}`;

    const reject = (reason: string): BoardRequest => {
      const req: BoardRequest = {
        id: requestId,
        clubId: club.id,
        type,
        facilityType,
        requestedAmountEur,
        requestedLevels,
        requestedSeats,
        requestedDate: currentDate,
        status: 'REJECTED',
        reason,
      };
      existingRequests.unshift(req);
      return req;
    };

    if (!fin) {
      return reject('Club financial ledger unavailable.');
    }

    if (pendingObs > 0) {
      return reject(
        `Club has €${pendingObs.toLocaleString()} in unpaid contractual obligations that must be cleared first.`
      );
    }

    if (confidence < 40) {
      return reject(
        `Board confidence (${confidence}/100) is too low to approve new discretionary investments.`
      );
    }

    if (type === 'INCREASE_TRANSFER_BUDGET') {
      const amount = Math.max(0, Math.round(requestedAmountEur ?? 1000000));
      // Budget allocation cannot exceed available unallocated cash reserve
      const minReserve = Math.max(500000, fin.committedWeeklyWagesEur * 6);
      if (fin.transferBudgetEur + amount > Math.max(0, cash - minReserve)) {
        return reject(
          `Insufficient unallocated cash reserves (€${cash.toLocaleString()}) to safely expand transfer budget by €${amount.toLocaleString()}.`
        );
      }
      fin.transferBudgetEur += amount;
      const req: BoardRequest = {
        id: requestId,
        clubId: club.id,
        type,
        requestedAmountEur: amount,
        requestedDate: currentDate,
        status: 'APPROVED',
        reason: `Board approved transfer budget allocation increase of €${amount.toLocaleString()} from existing cash reserves.`,
      };
      existingRequests.unshift(req);
      return req;
    }

    if (type === 'INCREASE_WAGE_BUDGET') {
      const amount = Math.max(0, Math.round(requestedAmountEur ?? 15000));
      if (cash < (fin.weeklyWageBudgetEur + amount) * 10) {
        return reject(
          'Cash reserves cannot sustain a higher weekly wage ceiling over a 10-week commitment.'
        );
      }
      fin.weeklyWageBudgetEur += amount;
      const req: BoardRequest = {
        id: requestId,
        clubId: club.id,
        type,
        requestedAmountEur: amount,
        requestedDate: currentDate,
        status: 'APPROVED',
        reason: `Board approved weekly wage budget increase of €${amount.toLocaleString()}/wk.`,
      };
      existingRequests.unshift(req);
      return req;
    }

    if (type === 'EXPAND_STAFF_CAPACITY') {
      if (infra.staffCapacityBonus >= 4) {
        return reject('Maximum coaching staff capacity expansion has already been reached.');
      }
      const fee = 150000;
      if (cash < fee + 250000) {
        return reject('Insufficient cash reserves to fund additional coaching staff capacity.');
      }
      financialEngine.applyCashTransaction(
        club.id,
        'MISC',
        -fee,
        currentDate,
        'Board-approved coaching staff capacity expansion fee',
        `staff_cap_${requestId}`
      );
      infra.staffCapacityBonus += 1;
      const req: BoardRequest = {
        id: requestId,
        clubId: club.id,
        type,
        requestedAmountEur: fee,
        requestedDate: currentDate,
        status: 'APPROVED',
        reason: 'Board approved +1 first-team coaching staff slot.',
      };
      existingRequests.unshift(req);
      return req;
    }

    if (type === 'UPGRADE_FACILITY') {
      const fType = facilityType ?? 'TRAINING';
      if (fType === 'STADIUM_EXPANSION') {
        return reject('Use EXPAND_STADIUM request type for stadium expansion.');
      }
      if (infra.activeProjects.some((p) => p.facilityType === fType && p.status === 'IN_PROGRESS')) {
        return reject(`An upgrade project for ${fType} is already in progress.`);
      }
      const currentLevel = this.getFacilityLevel(infra, fType);
      if (currentLevel >= 100) {
        return reject(`${fType} is already at maximum level (100).`);
      }
      const toLevel = Math.min(100, currentLevel + Math.max(1, requestedLevels));
      const cost = this.estimateFacilityUpgradeCost(currentLevel, toLevel - currentLevel);
      const minReserve = Math.max(250000, fin.committedWeeklyWagesEur * 4);
      if (cash - cost < minReserve) {
        return reject(
          `Project cost (€${cost.toLocaleString()}) would breach minimum club cash reserve (€${minReserve.toLocaleString()}).`
        );
      }

      const completion = new Date(`${currentDate}T00:00:00Z`);
      completion.setUTCDate(completion.getUTCDate() + 45);
      const projectId = `proj_${club.id}_${fType}_${infra.activeProjects.length + infra.completedProjects.length + 1}`;

      financialEngine.applyCashTransaction(
        club.id,
        'MISC',
        -cost,
        currentDate,
        `Facility upgrade initiated: ${fType} (${currentLevel} -> ${toLevel})`,
        `project_payment_${projectId}_upfront`
      );

      const project: FacilityUpgradeProject = {
        id: projectId,
        clubId: club.id,
        facilityType: fType,
        fromLevel: currentLevel,
        toLevel,
        costEur: cost,
        startDate: currentDate,
        completionDate: completion.toISOString().slice(0, 10),
        status: 'IN_PROGRESS',
        isSimulated: true,
        dataSource: 'SIMULATED_TRANSACTION',
      };
      infra.activeProjects.push(project);

      const req: BoardRequest = {
        id: requestId,
        clubId: club.id,
        type,
        facilityType: fType,
        requestedLevels: toLevel - currentLevel,
        requestedAmountEur: cost,
        requestedDate: currentDate,
        status: 'APPROVED',
        reason: `Approved ${fType} upgrade (${currentLevel} -> ${toLevel}) for €${cost.toLocaleString()}, completing ${project.completionDate}.`,
        projectId,
      };
      existingRequests.unshift(req);
      return req;
    }

    if (type === 'EXPAND_STADIUM') {
      if (
        infra.activeProjects.some(
          (p) => p.facilityType === 'STADIUM_EXPANSION' && p.status === 'IN_PROGRESS'
        )
      ) {
        return reject('A stadium expansion project is already under construction.');
      }
      const seats = Math.max(1000, Math.min(20000, Math.round(requestedSeats)));
      const cost = this.estimateStadiumExpansionCost(seats);
      const minReserve = Math.max(500000, fin.committedWeeklyWagesEur * 4);
      if (cash - cost < minReserve) {
        return reject(
          `Stadium expansion cost (€${cost.toLocaleString()}) would breach minimum club cash reserve.`
        );
      }

      const penalty = Math.min(
        Math.round(stadiumOps.baseCapacity * 0.12),
        Math.round(seats * 0.5)
      );
      const completion = new Date(`${currentDate}T00:00:00Z`);
      completion.setUTCDate(completion.getUTCDate() + 90);
      const projectId = `proj_${club.id}_STADIUM_${infra.activeProjects.length + infra.completedProjects.length + 1}`;

      financialEngine.applyCashTransaction(
        club.id,
        'MISC',
        -cost,
        currentDate,
        `Stadium expansion initiated (+${seats.toLocaleString()} seats)`,
        `project_payment_${projectId}_upfront`
      );

      stadiumOps.constructionCapacityPenalty += penalty;

      const project: FacilityUpgradeProject = {
        id: projectId,
        clubId: club.id,
        facilityType: 'STADIUM_EXPANSION',
        fromLevel: this.getEffectiveStadiumCapacity(stadiumOps),
        toLevel: this.getEffectiveStadiumCapacity(stadiumOps) + penalty + seats,
        addedSeats: seats,
        constructionCapacityPenalty: penalty,
        costEur: cost,
        startDate: currentDate,
        completionDate: completion.toISOString().slice(0, 10),
        status: 'IN_PROGRESS',
        isSimulated: true,
        dataSource: 'SIMULATED_TRANSACTION',
      };
      infra.activeProjects.push(project);

      const req: BoardRequest = {
        id: requestId,
        clubId: club.id,
        type,
        facilityType: 'STADIUM_EXPANSION',
        requestedSeats: seats,
        requestedAmountEur: cost,
        requestedDate: currentDate,
        status: 'APPROVED',
        reason: `Approved +${seats.toLocaleString()} seat stadium expansion (€${cost.toLocaleString()}), completing ${project.completionDate}.`,
        projectId,
      };
      existingRequests.unshift(req);
      return req;
    }

    return reject('Unsupported board request type.');
  }

  /**
   * Completes construction projects idempotently once currentDate >= completionDate.
   */
  public static processProjectCompletions(params: {
    clubId: string;
    currentDate: string;
    infra: ClubInfrastructureState;
    stadiumOps: StadiumOperationsState;
    idempotency: OrgEventIdempotencyLedger;
    inbox?: CareerInboxMessage[];
    inboxKeys?: string[];
    isHumanClub?: boolean;
  }): FacilityUpgradeProject[] {
    const {
      currentDate,
      infra,
      stadiumOps,
      idempotency,
      inbox,
      inboxKeys,
      isHumanClub,
    } = params;

    const completedNow: FacilityUpgradeProject[] = [];
    const remaining: FacilityUpgradeProject[] = [];

    for (const proj of infra.activeProjects) {
      if (proj.status === 'IN_PROGRESS' && currentDate >= proj.completionDate) {
        if (!idempotency.processedProjectCompletionIds.includes(proj.id)) {
          idempotency.processedProjectCompletionIds.push(proj.id);

          if (proj.facilityType === 'STADIUM_EXPANSION') {
            stadiumOps.completedExpansionSeats += proj.addedSeats ?? 0;
            stadiumOps.constructionCapacityPenalty = Math.max(
              0,
              stadiumOps.constructionCapacityPenalty - (proj.constructionCapacityPenalty ?? 0)
            );
          } else {
            this.setFacilityLevel(infra, proj.facilityType, proj.toLevel);
          }

          proj.status = 'COMPLETED';
          infra.completedProjects.push(proj);
          completedNow.push(proj);

          if (isHumanClub && inbox && inboxKeys) {
            InboxEngine.addMessage(inbox, inboxKeys, {
              eventKey: `proj_done_${proj.id}`,
              category: 'BOARD_EVALUATION',
              date: currentDate,
              title: `Infrastructure Completed: ${proj.facilityType}`,
              content:
                proj.facilityType === 'STADIUM_EXPANSION'
                  ? `Stadium expansion (+${(proj.addedSeats ?? 0).toLocaleString()} seats) is now open.`
                  : `${proj.facilityType} upgrade to level ${proj.toLevel} is complete.`,
              actionUrl: 'infrastructure',
              actionLabel: 'View Facilities',
            });
          }
        }
      } else {
        remaining.push(proj);
      }
    }

    infra.activeProjects = remaining;
    return completedNow;
  }

  /**
   * Autonomous AI club organizational decisions (monthly) operating under
   * the exact same financial constraints as human-controlled clubs.
   */
  public static processMonthlyAIClubOperations(params: {
    club: SimClub;
    currentDate: string;
    infra: ClubInfrastructureState;
    stadiumOps: StadiumOperationsState;
    clubStaff: ClubStaffMember[];
    freeAgents: ClubStaffMember[];
    financialEngine: FinancialEngine;
    profile: ClubFinancialProfile;
  }): void {
    const {
      club,
      currentDate,
      infra,
      stadiumOps,
      clubStaff,
      freeAgents,
      financialEngine,
    } = params;

    const fin = financialEngine.getFinances(club.id);
    if (!fin) return;

    // 1. Fill critical staff vacancies if affordable
    for (const role of ['HEAD_PHYSIO', 'FIRST_TEAM_COACH', 'YOUTH_COACH'] as const) {
      const hasRole = clubStaff.some((s) => s.status === 'ACTIVE' && s.role === role);
      if (!hasRole && fin.balanceEur > 1500000) {
        const candidate = freeAgents.find((f) => f.role === role && f.status === 'FREE_AGENT');
        if (candidate) {
          StaffEngine.hireStaff({
            clubId: club.id,
            candidateId: candidate.id,
            offeredWeeklyWageEur: candidate.weeklyWageEur,
            contractYears: 2,
            currentDate,
            clubStaff,
            freeAgents,
            infra,
            financialEngine,
          });
        }
      }
    }

    // 2. Invest in training/youth facilities only when cash reserves are healthy
    const minSurplus = Math.max(8000000, fin.committedWeeklyWagesEur * 20);
    if (
      fin.balanceEur > minSurplus &&
      infra.activeProjects.length === 0 &&
      infra.trainingFacilities < 85
    ) {
      const cost = this.estimateFacilityUpgradeCost(infra.trainingFacilities, 3);
      if (fin.balanceEur - cost > minSurplus * 0.7) {
        this.submitBoardRequest({
          club,
          type: 'UPGRADE_FACILITY',
          facilityType: 'TRAINING',
          requestedLevels: 3,
          currentDate,
          infra,
          stadiumOps,
          financialEngine,
          boardState: {
            clubId: club.id,
            stintId: `ai_${club.id}`,
            confidence: 70,
            matchesEvaluatedInStint: 0,
            pendingRenewalOffer: null,
            objectives: [],
            evaluations: [],
            completedEvaluationIds: [],
          },
          obligations: [],
          existingRequests: [],
        });
      }
    }
  }
}
