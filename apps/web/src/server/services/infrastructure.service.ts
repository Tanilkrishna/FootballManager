import { InfrastructureEngine, StaffEngine } from '@fbm/engine';
import type { BoardRequestType, FacilityType } from '@fbm/engine';
import { prisma } from '../db/client.ts';
import { CareerService } from './career.service.ts';

export class InfrastructureService {
  private static async getVerifiedStadiumInfo(clubId: string) {
    const club = await prisma.club.findUnique({
      where: { id: clubId },
      select: { stadium: { select: { name: true, capacity: true, city: true } } },
    });
    return club?.stadium ?? null;
  }

  public static async getInfrastructureOverview(saveId: string) {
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
        stadiumInfo: null,
        infrastructure: null,
        stadiumOps: null,
        effectiveCapacity: 0,
        boardRequests: [],
        upgradeEstimates: {},
      };
    }

    const clubId = metadata.clubId;
    const club = world.clubs.find((c) => c.id === clubId) ?? null;
    const stadiumInfo = await this.getVerifiedStadiumInfo(clubId);
    const org = world.ensureClubOrgInitialized(clubId, stadiumInfo?.capacity ?? undefined);
    const infra = org.infrastructureByClub[clubId];
    const stadiumOps = org.stadiumOpsByClub[clubId];
    const fin = world.transferMarket.finances.getFinances(clubId);
    const staff = org.staffByClub[clubId] ?? [];
    const staffEffects = StaffEngine.computeStaffEffects(staff, infra);
    const medicalFacilityBonusPct = Math.max(0, (infra.medicalFacilities - 50) * 0.2);
    const combinedMedicalRecoveryPct = Math.min(25, medicalFacilityBonusPct + staffEffects.injuryRecoveryReductionPct);
    const scoutingSpeedBonusPct = Math.min(40, Math.max(0, (infra.scoutingNetworkLevel - 50) * 0.4));

    return {
      version,
      employmentStatus: cs.humanManager.employmentStatus,
      club: club ? { id: club.id, name: club.name, shortName: club.shortName } : null,
      stadiumInfo,
      cashBalanceEur: fin?.balanceEur ?? 0,
      infrastructure: infra,
      stadiumOps,
      effectiveCapacity: InfrastructureEngine.getEffectiveStadiumCapacity(stadiumOps),
      activeEffects: {
        medicalRecoveryBonusPct: Number(combinedMedicalRecoveryPct.toFixed(1)),
        injuryRecoveryReductionPct: staffEffects.injuryRecoveryReductionPct,
        matchPrepInsightLevel: staffEffects.matchPrepInsightLevel,
        scoutingSpeedBonusPct: Number(scoutingSpeedBonusPct.toFixed(1)),
      },
      boardRequests: org.boardRequests.filter((r) => r.clubId === clubId).slice(0, 25),
      upgradeEstimates: {
        TRAINING: InfrastructureEngine.estimateFacilityUpgradeCost(infra.trainingFacilities, 5),
        YOUTH_FACILITIES: InfrastructureEngine.estimateFacilityUpgradeCost(infra.youthFacilities, 5),
        YOUTH_RECRUITMENT: InfrastructureEngine.estimateFacilityUpgradeCost(infra.youthRecruitment, 5),
        MEDICAL: InfrastructureEngine.estimateFacilityUpgradeCost(infra.medicalFacilities, 5),
        ANALYSIS: InfrastructureEngine.estimateFacilityUpgradeCost(infra.analysisFacilities, 5),
        SCOUTING_NETWORK: InfrastructureEngine.estimateFacilityUpgradeCost(infra.scoutingNetworkLevel, 5),
        STADIUM_2500: InfrastructureEngine.estimateStadiumExpansionCost(2500),
      },
    };
  }

  public static async submitBoardRequest(
    saveId: string,
    params: {
      type: BoardRequestType;
      facilityType?: FacilityType;
      requestedAmountEur?: number;
      requestedLevels?: number;
      requestedSeats?: number;
      expectedVersion?: number;
    }
  ) {
    const VALID_TYPES: BoardRequestType[] = [
      'INCREASE_TRANSFER_BUDGET',
      'INCREASE_WAGE_BUDGET',
      'EXPAND_STAFF_CAPACITY',
      'UPGRADE_FACILITY',
      'EXPAND_STADIUM',
    ];
    if (!VALID_TYPES.includes(params.type)) {
      throw new Error(`DomainValidation: Unsupported board request type "${String(params.type)}".`);
    }
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    if (params.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }

    const club = world.clubs.find((c) => c.id === clubId);
    if (!club) {
      throw new Error(`ClubNotFound: Club "${clubId}" not found.`);
    }

    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });
    const stadiumInfo = await this.getVerifiedStadiumInfo(clubId);
    const org = world.ensureClubOrgInitialized(clubId, stadiumInfo?.capacity ?? undefined);
    const curDate = world.currentDate.toISOString().slice(0, 10);

    const request = InfrastructureEngine.submitBoardRequest({
      club,
      type: params.type,
      facilityType: params.facilityType,
      requestedAmountEur: params.requestedAmountEur,
      requestedLevels: params.requestedLevels,
      requestedSeats: params.requestedSeats,
      currentDate: curDate,
      infra: org.infrastructureByClub[clubId],
      stadiumOps: org.stadiumOpsByClub[clubId],
      financialEngine: world.transferMarket.finances,
      boardState: cs.boardState,
      obligations: cs.outstandingObligations,
      existingRequests: org.boardRequests,
    });

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version, { requireNoActiveMatch: true });
    return { success: true, version: newVersion, request };
  }
}
