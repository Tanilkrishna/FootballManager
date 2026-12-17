import { InboxEngine, JobMarketEngine, ManagerReputationEngine } from '@fbm/engine';
import { CareerService } from './career.service.ts';

export class JobMarketService {
  public static async getJobMarketState(saveId: string) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });

    const vacanciesWithReasons = cs.jobMarket.vacancies.map((v) => ({
      ...v,
      suitabilityScore: JobMarketEngine.computeSuitability(cs.humanManager, v),
      interestReasons: ManagerReputationEngine.explainClubInterest(
        cs.humanManager,
        v,
        cs.careerHistory
      ),
    }));

    return {
      version,
      currentDate: world.currentDate.toISOString().slice(0, 10),
      humanManager: cs.humanManager,
      vacancies: vacanciesWithReasons,
      applications: cs.jobMarket.applications,
      offers: cs.jobMarket.offers,
    };
  }

  public static async applyToVacancy(saveId: string, vacancyId: string, expectedVersion?: number) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (expectedVersion !== undefined && expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${expectedVersion}, current is ${version}.`);
    }
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });

    const vacancy = cs.jobMarket.vacancies.find((v) => v.id === vacancyId);
    if (!vacancy) {
      throw new Error(`VacancyNotFound: Vacancy "${vacancyId}" not found.`);
    }

    const curDate = world.currentDate.toISOString().slice(0, 10);
    const result = JobMarketEngine.submitApplication({
      manager: cs.humanManager,
      vacancy,
      applications: cs.jobMarket.applications,
      offers: cs.jobMarket.offers,
      currentDate: curDate,
    });

    if (result.offer) {
      InboxEngine.addMessage(cs.inbox, cs.processedEventKeys, {
        eventKey: `job_offer_${result.offer.id}`,
        category: 'JOB_OFFER',
        date: curDate,
        title: `Job Offer from ${result.offer.clubName}`,
        content: `${result.offer.clubName} has offered you a ${result.offer.durationYears}-year manager contract at €${result.offer.weeklyWageEur.toLocaleString()}/week.`,
        actionUrl: 'jobs',
        actionLabel: 'View Job Centre',
        priority: 'HIGH',
        decisionType: 'JOB_OFFER',
        operationId: result.offer.id,
        actionStatus: 'PENDING',
        mandatory: false,
        deadlineDate: result.offer.expiresDate,
      });
    }

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
    return { success: true, version: newVersion, ...result };
  }

  public static async respondToOffer(
    saveId: string,
    offerId: string,
    action: 'ACCEPT' | 'REJECT' | 'COUNTER',
    params?: {
      requestedWeeklyWageEur?: number;
      requestedDurationYears?: number;
      requestedSigningBonusEur?: number;
      expectedVersion?: number;
    }
  ) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (params?.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });

    const offer = cs.jobMarket.offers.find((o) => o.id === offerId);
    if (!offer) {
      throw new Error(`OfferNotFound: Offer "${offerId}" not found.`);
    }
    const application = cs.jobMarket.applications.find((a) => a.id === offer.applicationId);
    const vacancy = cs.jobMarket.vacancies.find((v) => v.id === offer.vacancyId);
    if (!application || !vacancy) {
      throw new Error(`OfferContextNotFound: Missing vacancy or application for offer "${offerId}".`);
    }

    const curDate = world.currentDate.toISOString().slice(0, 10);

    if (action === 'REJECT') {
      offer.status = 'REJECTED';
      application.status = 'REJECTED';
      if (vacancy.status === 'INTERVIEWING') vacancy.status = 'OPEN';
      InboxEngine.resolveDecision(cs.inbox, offer.id, 'REJECTED', curDate, 'REJECT');
      const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return { success: true, version: newVersion, offer };
    }

    if (action === 'COUNTER') {
      const neg = JobMarketEngine.negotiateOffer({
        offer,
        vacancy,
        application,
        requestedWeeklyWageEur: params?.requestedWeeklyWageEur ?? offer.weeklyWageEur,
        requestedDurationYears: params?.requestedDurationYears ?? offer.durationYears,
        requestedSigningBonusEur: params?.requestedSigningBonusEur ?? offer.signingBonusEur,
        currentDate: curDate,
      });
      if (neg.offer.status === 'REJECTED') {
        InboxEngine.resolveDecision(cs.inbox, offer.id, 'REJECTED', curDate, 'COUNTER_REJECTED');
      }
      const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version);
      return { success: true, version: newVersion, outcome: neg.outcome, offer: neg.offer };
    }

    // ACCEPT -> validate eligibility & expiration, then atomic club switch
    if (cs.humanManager.employmentStatus === 'RETIRED') {
      throw new Error('ManagerRetired: Retired managers cannot accept job offers.');
    }
    if (offer.status !== 'PENDING' && offer.status !== 'NEGOTIATING') {
      throw new Error(`InvalidOfferStatus: Offer "${offerId}" is "${offer.status}".`);
    }
    if (curDate > offer.expiresDate) {
      offer.status = 'EXPIRED';
      application.status = 'EXPIRED';
      await CareerService.saveCareerWorld(saveId, world, metadata, version);
      throw new Error(`OfferExpired: Offer "${offerId}" expired on ${offer.expiresDate}.`);
    }
    if (vacancy.status !== 'OPEN' && vacancy.status !== 'INTERVIEWING') {
      throw new Error(`VacancyClosed: Vacancy "${vacancy.id}" is already "${vacancy.status}".`);
    }

    world.switchHumanClub(offer.clubId, offer);
    InboxEngine.resolveDecision(cs.inbox, offer.id, 'ACCEPTED', curDate, 'ACCEPT');
    const { version: newVersion } = await CareerService.commitEmploymentMutation(saveId, world, metadata, version);
    return {
      success: true,
      version: newVersion,
      newClubId: offer.clubId,
      employmentStatus: cs.humanManager.employmentStatus,
      offer,
    };
  }
}
