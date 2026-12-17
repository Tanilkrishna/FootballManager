import type { SimClub, SimCompetition, StandingEntry } from '../types/index.js';
import { AIManager } from '../manager/ai-manager.js';
import { ManagerProfileFactory } from '../manager/manager-profile.js';
import type {
  AIManagerEmployment,
  HumanManagerIdentity,
  JobApplication,
  ManagerJobOffer,
  ManagerJobVacancy,
} from './career-types.js';
import { ManagerContractEngine } from './manager-contract-engine.js';

export class JobMarketEngine {
  /**
   * Initializes persistent AI manager employment records for all AI-controlled clubs.
   */
  public static initializeAIEmployments(params: {
    clubs: SimClub[];
    managers: Map<string, AIManager>;
    humanClubId: string | null;
    startDate: string;
  }): Record<string, AIManagerEmployment> {
    const out: Record<string, AIManagerEmployment> = {};
    for (const club of params.clubs) {
      if (club.id === params.humanClubId) continue;
      const aiMgr = params.managers.get(club.id);
      if (!aiMgr) continue;
      out[club.id] = {
        managerId: aiMgr.profile.id,
        clubId: club.id,
        name: aiMgr.name,
        nationality: 'International',
        reputation: Math.max(35, Math.min(95, (club.reputation || 60) - 2)),
        contractStartDate: params.startDate,
        contractEndDate: ManagerContractEngine.addYearsToIsoDate(params.startDate, 2),
        weeklyWageEur: ManagerContractEngine.estimateWeeklySalary(club.reputation || 60, club.reputation || 60),
        confidence: 65,
        isCaretaker: false,
        isSimulated: true,
        dataSource: 'SIMULATION_INITIALIZED',
      };
    }
    return out;
  }

  /**
   * Creates an independent AI manager/caretaker for a club when vacated by the human manager.
   * Never reuses the human manager's identity.
   */
  public static createReplacementAIManager(params: {
    club: SimClub;
    date: string;
    seedSuffix: string;
    isCaretaker?: boolean;
  }): { aiManager: AIManager; employment: AIManagerEmployment } {
    const mgrId = `mgr_ai_${params.club.id}_${params.seedSuffix}`;
    const name = params.isCaretaker
      ? `${params.club.shortName} Caretaker`
      : `${params.club.shortName} Head Coach`;
    const profile = ManagerProfileFactory.createBalancedProfile(mgrId, name, params.club.id);
    const aiManager = new AIManager(profile);
    const employment: AIManagerEmployment = {
      managerId: mgrId,
      clubId: params.club.id,
      name,
      nationality: 'International',
      reputation: Math.max(40, Math.min(90, (params.club.reputation || 60) - 4)),
      contractStartDate: params.date,
      contractEndDate: ManagerContractEngine.addYearsToIsoDate(params.date, params.isCaretaker ? 1 : 2),
      weeklyWageEur: ManagerContractEngine.estimateWeeklySalary(params.club.reputation || 60, 60),
      confidence: 60,
      isCaretaker: Boolean(params.isCaretaker),
      isSimulated: true,
      dataSource: 'SIMULATION_INITIALIZED',
    };
    return { aiManager, employment };
  }

  public static openVacancy(params: {
    vacancies: ManagerJobVacancy[];
    club: SimClub;
    competitionName: string;
    reason: ManagerJobVacancy['reason'];
    openedDate: string;
  }): ManagerJobVacancy {
    const existing = params.vacancies.find(
      (v) => v.clubId === params.club.id && (v.status === 'OPEN' || v.status === 'INTERVIEWING')
    );
    if (existing) return existing;

    const rep = params.club.reputation || 60;
    const baseWage = ManagerContractEngine.estimateWeeklySalary(rep, rep);
    const vacancy: ManagerJobVacancy = {
      id: `vac_${params.club.id}_${params.openedDate}_${params.vacancies.length + 1}`,
      clubId: params.club.id,
      clubName: params.club.name,
      competitionId: params.club.competitionId,
      competitionName: params.competitionName,
      clubReputation: rep,
      minReputation: Math.max(15, rep - 22),
      offeredWeeklyWageMin: Math.round((baseWage * 0.8) / 100) * 100,
      offeredWeeklyWageMax: Math.round((baseWage * 1.25) / 100) * 100,
      reason: params.reason,
      openedDate: params.openedDate,
      status: 'OPEN',
    };
    params.vacancies.unshift(vacancy);
    return vacancy;
  }

  /**
   * Monthly organic AI managerial evaluation & vacancy generation.
   * Uses underperformance / contract expiry without a forced dismissal quota.
   */
  public static processMonthlyAIJobMarket(params: {
    monthKey: string;
    currentDate: string;
    clubs: SimClub[];
    competitions: SimCompetition[];
    standingsByComp: Map<string, StandingEntry[]>;
    humanClubId: string | null;
    aiEmployments: Record<string, AIManagerEmployment>;
    vacancies: ManagerJobVacancy[];
    applications: JobApplication[];
    offers: ManagerJobOffer[];
    lastVacancyCheckMonth?: string;
  }): { newVacancies: ManagerJobVacancy[]; expiredOffers: ManagerJobOffer[]; updatedMonthKey: string } {
    const expiredOffers: ManagerJobOffer[] = [];
    for (const offer of params.offers) {
      if ((offer.status === 'PENDING' || offer.status === 'NEGOTIATING') && params.currentDate > offer.expiresDate) {
        offer.status = 'EXPIRED';
        expiredOffers.push(offer);
        const app = params.applications.find((a) => a.id === offer.applicationId);
        if (app && (app.status === 'OFFERED' || app.status === 'NEGOTIATING')) {
          app.status = 'EXPIRED';
        }
      }
    }

    if (params.lastVacancyCheckMonth === params.monthKey) {
      return { newVacancies: [], expiredOffers, updatedMonthKey: params.monthKey };
    }

    const newVacancies: ManagerJobVacancy[] = [];

    for (const club of params.clubs) {
      if (club.id === params.humanClubId) continue;
      const emp = params.aiEmployments[club.id];
      if (!emp) continue;

      const comp = params.competitions.find((c) => c.id === club.competitionId);
      const standings = params.standingsByComp.get(club.competitionId) || [];
      const rankIdx = standings.findIndex((s) => s.clubId === club.id);
      const played = rankIdx >= 0 ? standings[rankIdx].played : 0;

      let sackReason: ManagerJobVacancy['reason'] | null = null;
      if (params.currentDate >= emp.contractEndDate) {
        sackReason = 'CONTRACT_EXPIRED';
      } else if (played >= 10 && rankIdx >= 0) {
        const expectedIdx = Math.max(0, Math.round(((100 - (club.reputation || 60)) / 100) * (standings.length - 1)));
        if (rankIdx - expectedIdx >= 6) {
          emp.confidence = Math.max(0, emp.confidence - 18);
        } else if (rankIdx <= expectedIdx) {
          emp.confidence = Math.min(100, emp.confidence + 5);
        }
        if (emp.confidence < 20) {
          sackReason = 'SACKED';
        }
      }

      if (sackReason) {
        const v = this.openVacancy({
          vacancies: params.vacancies,
          club,
          competitionName: comp?.name || club.competitionId,
          reason: sackReason,
          openedDate: params.currentDate,
        });
        newVacancies.push(v);
        emp.isCaretaker = true;
        emp.confidence = 50;
      }
    }

    for (const v of params.vacancies) {
      if (v.status !== 'OPEN') continue;
      const ageDays = Math.floor(
        (new Date(`${params.currentDate}T00:00:00.000Z`).getTime() -
          new Date(`${v.openedDate}T00:00:00.000Z`).getTime()) /
          86400000
      );
      const hasActiveHumanApp = params.applications.some(
        (a) =>
          a.vacancyId === v.id &&
          (a.status === 'INTERVIEW_SCHEDULED' || a.status === 'OFFERED' || a.status === 'NEGOTIATING')
      );
      if (ageDays >= 28 && !hasActiveHumanApp) {
        v.status = 'FILLED';
        v.filledDate = params.currentDate;
        v.filledByManagerId = `mgr_ai_hired_${v.clubId}_${params.currentDate}`;
        const emp = params.aiEmployments[v.clubId];
        if (emp) {
          emp.managerId = v.filledByManagerId;
          emp.name = `${v.clubName} Manager`;
          emp.isCaretaker = false;
          emp.confidence = 65;
          emp.contractStartDate = params.currentDate;
          emp.contractEndDate = ManagerContractEngine.addYearsToIsoDate(params.currentDate, 2);
        }
      }
    }

    return { newVacancies, expiredOffers, updatedMonthKey: params.monthKey };
  }

  public static computeSuitability(manager: HumanManagerIdentity, vacancy: ManagerJobVacancy): number {
    const repDiff = manager.reputation - vacancy.minReputation;
    const base = 55 + repDiff * 1.4 + Math.min(15, manager.experienceYears * 1.5);
    return Math.max(0, Math.min(100, Math.round(base)));
  }

  public static submitApplication(params: {
    manager: HumanManagerIdentity;
    vacancy: ManagerJobVacancy;
    applications: JobApplication[];
    offers: ManagerJobOffer[];
    currentDate: string;
  }): { application: JobApplication; offer: ManagerJobOffer | null } {
    const { manager, vacancy, applications, offers, currentDate } = params;

    if (manager.employmentStatus === 'RETIRED') {
      throw new Error('ManagerRetired: Retired managers cannot apply for jobs.');
    }
    if (vacancy.status !== 'OPEN' && vacancy.status !== 'INTERVIEWING') {
      throw new Error(`VacancyClosed: Vacancy "${vacancy.id}" is "${vacancy.status}".`);
    }
    if (manager.currentClubId === vacancy.clubId) {
      throw new Error('AlreadyEmployedAtClub: Cannot apply to your current club.');
    }
    if (applications.some((a) => a.vacancyId === vacancy.id && a.status !== 'WITHDRAWN' && a.status !== 'REJECTED' && a.status !== 'EXPIRED')) {
      throw new Error('DuplicateApplication: Application already active for this vacancy.');
    }

    const suitability = this.computeSuitability(manager, vacancy);
    const app: JobApplication = {
      id: `app_${vacancy.id}_${currentDate}_${applications.length + 1}`,
      vacancyId: vacancy.id,
      clubId: vacancy.clubId,
      managerId: manager.id,
      appliedDate: currentDate,
      status: 'APPLIED',
      suitabilityScore: suitability,
    };

    if (suitability < 40 || manager.reputation < vacancy.minReputation) {
      app.status = 'REJECTED';
      app.rejectionReason = `Reputation (${manager.reputation}) below club requirement (${vacancy.minReputation}).`;
      applications.unshift(app);
      return { application: app, offer: null };
    }

    vacancy.status = 'INTERVIEWING';
    app.status = 'OFFERED';
    app.interviewDate = currentDate;
    app.interviewSummary = `Board impressed by tactical philosophy (${manager.tacticalPhilosophy}) and suitability (${suitability}/100).`;
    applications.unshift(app);

    const offeredWage = Math.round(
      (vacancy.offeredWeeklyWageMin + (vacancy.offeredWeeklyWageMax - vacancy.offeredWeeklyWageMin) * Math.min(1, suitability / 100)) /
        100
    ) * 100;

    const offer: ManagerJobOffer = {
      id: `offer_${app.id}`,
      vacancyId: vacancy.id,
      applicationId: app.id,
      clubId: vacancy.clubId,
      clubName: vacancy.clubName,
      offeredDate: currentDate,
      expiresDate: new Date(new Date(`${currentDate}T00:00:00.000Z`).getTime() + 14 * 86400000).toISOString().slice(0, 10),
      weeklyWageEur: offeredWage,
      durationYears: 2,
      signingBonusEur: Math.round(offeredWage * 3),
      compensationPct: 0.5,
      maxCompensationWeeks: 26,
      status: 'PENDING',
      counterRoundsUsed: 0,
      maxCounterRounds: 2,
    };
    offers.unshift(offer);

    return { application: app, offer };
  }

  public static negotiateOffer(params: {
    offer: ManagerJobOffer;
    vacancy: ManagerJobVacancy;
    application: JobApplication;
    requestedWeeklyWageEur: number;
    requestedDurationYears: number;
    requestedSigningBonusEur: number;
    currentDate: string;
  }): { outcome: 'COUNTERED' | 'ACCEPTED_TERMS' | 'REJECTED'; offer: ManagerJobOffer } {
    const { offer, vacancy, application, requestedWeeklyWageEur, requestedDurationYears, requestedSigningBonusEur, currentDate } = params;

    if (offer.status !== 'PENDING' && offer.status !== 'NEGOTIATING') {
      throw new Error(`InvalidOfferStatus: Offer "${offer.id}" is "${offer.status}".`);
    }
    if (currentDate > offer.expiresDate) {
      offer.status = 'EXPIRED';
      application.status = 'EXPIRED';
      throw new Error(`OfferExpired: Offer "${offer.id}" expired on ${offer.expiresDate}.`);
    }

    if (requestedWeeklyWageEur > vacancy.offeredWeeklyWageMax * 1.35 || requestedDurationYears > 5) {
      offer.status = 'REJECTED';
      offer.rejectionReason = 'Board rejected excessive wage or contract length demands.';
      application.status = 'REJECTED';
      application.rejectionReason = offer.rejectionReason;
      if (vacancy.status === 'INTERVIEWING') vacancy.status = 'OPEN';
      return { outcome: 'REJECTED', offer };
    }

    offer.counterRoundsUsed += 1;
    if (offer.counterRoundsUsed > offer.maxCounterRounds) {
      offer.status = 'REJECTED';
      offer.rejectionReason = 'Negotiation breakdown after maximum counteroffer rounds.';
      application.status = 'REJECTED';
      if (vacancy.status === 'INTERVIEWING') vacancy.status = 'OPEN';
      return { outcome: 'REJECTED', offer };
    }

    if (requestedWeeklyWageEur <= vacancy.offeredWeeklyWageMax && requestedDurationYears >= 1 && requestedDurationYears <= 4) {
      offer.weeklyWageEur = Math.round(requestedWeeklyWageEur / 100) * 100;
      offer.durationYears = requestedDurationYears;
      offer.signingBonusEur = Math.min(vacancy.offeredWeeklyWageMax * 6, Math.max(0, Math.round(requestedSigningBonusEur)));
      offer.status = 'NEGOTIATING';
      application.status = 'NEGOTIATING';
      return { outcome: 'ACCEPTED_TERMS', offer };
    }

    offer.weeklyWageEur = Math.round(((offer.weeklyWageEur + vacancy.offeredWeeklyWageMax) / 2) / 100) * 100;
    offer.durationYears = Math.min(4, Math.max(1, requestedDurationYears));
    offer.status = 'NEGOTIATING';
    application.status = 'NEGOTIATING';
    return { outcome: 'COUNTERED', offer };
  }
}
