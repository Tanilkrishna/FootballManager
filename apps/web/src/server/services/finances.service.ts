import { OrganizationFinanceEngine } from '@fbm/engine';
import { prisma } from '../db/client.ts';
import { CareerService } from './career.service.ts';

export class FinancesService {
  private static async getVerifiedStadiumCapacity(clubId: string): Promise<number | undefined> {
    const club = await prisma.club.findUnique({
      where: { id: clubId },
      select: { stadium: { select: { capacity: true } } },
    });
    return club?.stadium?.capacity ?? undefined;
  }

  public static async getFinancesOverview(saveId: string) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });

    if (!metadata.clubId) {
      return {
        version,
        employmentStatus: cs.humanManager.employmentStatus,
        club: null,
        finances: null,
        profile: null,
        stadiumOps: null,
        forecast30d: null,
        forecast90d: null,
        policyAssessment: null,
        transactions: [],
        obligations: cs.outstandingObligations,
      };
    }

    const clubId = metadata.clubId;
    const club = world.clubs.find((c) => c.id === clubId) ?? null;
    if (!club) {
      throw new Error(`ClubNotFound: Club "${clubId}" not found in career world.`);
    }

    const cap = await this.getVerifiedStadiumCapacity(clubId);
    const org = world.ensureClubOrgInitialized(clubId, cap);
    const finEngine = world.transferMarket.finances;
    const finances = finEngine.getFinances(clubId) ?? null;
    const profile = org.financialProfilesByClub[clubId];
    const infra = org.infrastructureByClub[clubId];
    const stadiumOps = org.stadiumOpsByClub[clubId];
    const managerWeeklyWageEur = cs.activeContract?.weeklyWageEur ?? 0;

    const curDate = world.currentDate.getTime();
    const homeMatches30 = world.fixtures.filter((f) => {
      if (f.homeClubId !== clubId || f.status !== 'SCHEDULED') return false;
      const t = new Date(f.scheduledDate).getTime();
      return t >= curDate && t <= curDate + 30 * 86400000;
    }).length;
    const homeMatches90 = world.fixtures.filter((f) => {
      if (f.homeClubId !== clubId || f.status !== 'SCHEDULED') return false;
      const t = new Date(f.scheduledDate).getTime();
      return t >= curDate && t <= curDate + 90 * 86400000;
    }).length;

    const forecast30d = OrganizationFinanceEngine.generateCashFlowForecast({
      club,
      horizonDays: 30,
      financialEngine: finEngine,
      profile,
      infra,
      stadiumOps,
      managerWeeklyWageEur,
      obligations: cs.outstandingObligations,
      remainingHomeMatchesInHorizon: homeMatches30,
    });

    const forecast90d = OrganizationFinanceEngine.generateCashFlowForecast({
      club,
      horizonDays: 90,
      financialEngine: finEngine,
      profile,
      infra,
      stadiumOps,
      managerWeeklyWageEur,
      obligations: cs.outstandingObligations,
      remainingHomeMatchesInHorizon: homeMatches90,
    });

    const policyAssessment = OrganizationFinanceEngine.assessFinancialPolicy({
      club,
      competitionId: club.competitionId,
      season: world.currentSeason,
      financialEngine: finEngine,
      profile,
      stadiumOps,
      managerWeeklyWageEur,
    });

    const transactions = finEngine.getTransactions(clubId).slice(-60).reverse();

    return {
      version,
      employmentStatus: cs.humanManager.employmentStatus,
      club: { id: club.id, name: club.name, shortName: club.shortName },
      finances,
      profile,
      stadiumOps,
      managerWeeklyWageEur,
      forecast30d,
      forecast90d,
      policyAssessment,
      transactions,
      obligations: cs.outstandingObligations.filter((o) => o.clubId === clubId),
    };
  }

  public static async updateTicketPricing(
    saveId: string,
    params: { ticketPriceEur: number; expectedVersion?: number }
  ) {
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    if (params.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }

    const price = Math.round(Number(params.ticketPriceEur));
    if (!Number.isFinite(price) || price < 10 || price > 200) {
      throw new Error('DomainValidation: Ticket price must be between €10 and €200.');
    }

    const cap = await this.getVerifiedStadiumCapacity(clubId);
    const org = world.ensureClubOrgInitialized(clubId, cap);
    org.stadiumOpsByClub[clubId].ticketPriceEur = price;

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version, { requireNoActiveMatch: true });
    return { success: true, version: newVersion, ticketPriceEur: price };
  }
}
