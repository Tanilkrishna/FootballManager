import { ALL_CLUB_STAFF_ROLES, StaffEngine } from '@fbm/engine';
import type { ClubStaffRole } from '@fbm/engine';
import { CareerService } from './career.service.ts';

export class StaffService {
  public static async getStaffOverview(saveId: string) {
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
        staff: [],
        scouts: [],
        freeAgents: [],
        capacities: {},
        effects: null,
      };
    }

    const clubId = metadata.clubId;
    const club = world.clubs.find((c) => c.id === clubId) ?? null;
    const org = world.ensureClubOrgInitialized(clubId);
    const infra = org.infrastructureByClub[clubId];
    const staff = org.staffByClub[clubId] ?? [];
    const scouts = world.transferMarket.scouting.getScoutsForClub(clubId);

    const capacities: Record<ClubStaffRole, number> = {} as any;
    for (const role of ALL_CLUB_STAFF_ROLES) {
      capacities[role] = StaffEngine.getRoleCapacity(role, infra);
    }

    return {
      version,
      employmentStatus: cs.humanManager.employmentStatus,
      club: club ? { id: club.id, name: club.name, shortName: club.shortName } : null,
      staff,
      scouts,
      freeAgents: org.freeAgentStaff,
      capacities,
      effects: StaffEngine.computeStaffEffects(staff, infra),
    };
  }

  public static async hireStaff(
    saveId: string,
    params: {
      candidateId: string;
      offeredWeeklyWageEur: number;
      contractYears: number;
      expectedVersion?: number;
    }
  ) {
    if (!Number.isFinite(params.offeredWeeklyWageEur) || params.offeredWeeklyWageEur <= 0) {
      throw new Error('DomainValidation: Offered weekly wage must be a positive number.');
    }
    if (!Number.isFinite(params.contractYears) || params.contractYears < 1 || params.contractYears > 5) {
      throw new Error('DomainValidation: Contract duration must be between 1 and 5 years.');
    }
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    if (params.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }

    const org = world.ensureClubOrgInitialized(clubId);
    const curDate = world.currentDate.toISOString().slice(0, 10);
    const res = StaffEngine.hireStaff({
      clubId,
      candidateId: params.candidateId,
      offeredWeeklyWageEur: Math.round(params.offeredWeeklyWageEur),
      contractYears: Math.round(params.contractYears),
      currentDate: curDate,
      clubStaff: org.staffByClub[clubId],
      freeAgents: org.freeAgentStaff,
      infra: org.infrastructureByClub[clubId],
      financialEngine: world.transferMarket.finances,
    });

    if (!res.success) {
      throw new Error(`DomainValidation: ${res.reason}`);
    }

    org.financialProfilesByClub[clubId].managerAndStaffWeeklyWagesEur = org.staffByClub[clubId]
      .filter((s) => s.status === 'ACTIVE')
      .reduce((sum, s) => sum + s.weeklyWageEur, 0);

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version, { requireNoActiveMatch: true });
    return { success: true, version: newVersion, hired: res.hired };
  }

  public static async releaseStaff(
    saveId: string,
    staffId: string,
    params?: { expectedVersion?: number }
  ) {
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    if (params?.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }

    const org = world.ensureClubOrgInitialized(clubId);
    const curDate = world.currentDate.toISOString().slice(0, 10);
    const res = StaffEngine.releaseStaff({
      clubId,
      staffId,
      currentDate: curDate,
      clubStaff: org.staffByClub[clubId],
      freeAgents: org.freeAgentStaff,
      financialEngine: world.transferMarket.finances,
    });

    if (!res.success) {
      throw new Error(`DomainValidation: ${res.reason}`);
    }

    org.financialProfilesByClub[clubId].managerAndStaffWeeklyWagesEur = org.staffByClub[clubId]
      .filter((s) => s.status === 'ACTIVE')
      .reduce((sum, s) => sum + s.weeklyWageEur, 0);

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version, { requireNoActiveMatch: true });
    return { success: true, version: newVersion, severanceEur: res.severanceEur };
  }

  public static async renewStaff(
    saveId: string,
    staffId: string,
    params: { newWeeklyWageEur: number; additionalYears: number; expectedVersion?: number }
  ) {
    if (!Number.isFinite(params.newWeeklyWageEur) || params.newWeeklyWageEur <= 0) {
      throw new Error('DomainValidation: New weekly wage must be a positive number.');
    }
    if (!Number.isFinite(params.additionalYears) || params.additionalYears < 1 || params.additionalYears > 4) {
      throw new Error('DomainValidation: Renewal duration must be between 1 and 4 years.');
    }
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    if (params.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }

    const org = world.ensureClubOrgInitialized(clubId);
    const curDate = world.currentDate.toISOString().slice(0, 10);
    const res = StaffEngine.renewStaffContract({
      clubId,
      staffId,
      newWeeklyWageEur: Math.round(params.newWeeklyWageEur),
      additionalYears: Math.round(params.additionalYears),
      currentDate: curDate,
      clubStaff: org.staffByClub[clubId],
    });

    if (!res.success) {
      throw new Error(`DomainValidation: ${res.reason}`);
    }

    org.financialProfilesByClub[clubId].managerAndStaffWeeklyWagesEur = org.staffByClub[clubId]
      .filter((s) => s.status === 'ACTIVE')
      .reduce((sum, s) => sum + s.weeklyWageEur, 0);

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version, { requireNoActiveMatch: true });
    return { success: true, version: newVersion, staff: res.staff };
  }
}
