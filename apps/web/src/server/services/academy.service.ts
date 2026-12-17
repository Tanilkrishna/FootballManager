import { StaffEngine, YouthAcademyEngine } from '@fbm/engine';
import { CareerService } from './career.service.ts';

export class AcademyService {
  public static async getAcademyOverview(saveId: string) {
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
        academy: null,
        effects: null,
      };
    }

    const clubId = metadata.clubId;
    const club = world.clubs.find((c) => c.id === clubId) ?? null;
    const org = world.ensureClubOrgInitialized(clubId);
    const infra = org.infrastructureByClub[clubId];
    const academy = org.academyByClub[clubId];
    const effects = StaffEngine.computeStaffEffects(org.staffByClub[clubId] ?? [], infra);

    // Ensure current season intake is visible if newly initialized
    if (club && !academy.intakeSeasons.includes(world.currentSeason)) {
      YouthAcademyEngine.runAnnualYouthIntake({
        academy,
        club,
        season: world.currentSeason,
        dateStr: world.currentDate.toISOString().slice(0, 10),
        infra,
        staffEffects: effects,
        seed: 1337 + clubId.length * 37,
      });
    }

    const enrichedPlayers = academy.players.map((p) => ({
      ...p,
      weeksTrainedAtClub: p.trainingHistory
        .filter((h) => h.clubId === clubId)
        .reduce((sum, h) => sum + h.weeksTrained, 0),
      clubTrainedEligible: YouthAcademyEngine.isClubTrainedEligible(p, clubId),
    }));

    return {
      version,
      employmentStatus: cs.humanManager.employmentStatus,
      club: club ? { id: club.id, name: club.name, shortName: club.shortName } : null,
      academy: {
        ...academy,
        players: enrichedPlayers,
      },
      effects,
      youthFacilities: infra.youthFacilities,
      youthRecruitment: infra.youthRecruitment,
    };
  }

  public static async promotePlayer(
    saveId: string,
    params: { playerId: string; weeklyWageEur?: number; expectedVersion?: number }
  ) {
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    if (params.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }

    const org = world.ensureClubOrgInitialized(clubId);
    const curDate = world.currentDate.toISOString().slice(0, 10);
    const club = world.clubs.find((c) => c.id === clubId);
    const academy = org.academyByClub[clubId];
    if (club && !academy.intakeSeasons.includes(world.currentSeason)) {
      const infra = org.infrastructureByClub[clubId];
      const effects = StaffEngine.computeStaffEffects(org.staffByClub[clubId] ?? [], infra);
      YouthAcademyEngine.runAnnualYouthIntake({
        academy,
        club,
        season: world.currentSeason,
        dateStr: curDate,
        infra,
        staffEffects: effects,
        seed: 1337 + clubId.length * 37,
      });
    }
    const res = world.promoteAcademyPlayerToFirstTeam(clubId, params.playerId, params.weeklyWageEur);

    if (!res.success || !res.promotedPlayer) {
      throw new Error(`DomainValidation: ${res.reason}`);
    }

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version, { requireNoActiveMatch: true });
    return { success: true, version: newVersion, promotedPlayer: res.promotedPlayer };
  }

  public static async releasePlayer(
    saveId: string,
    params: { playerId: string; expectedVersion?: number }
  ) {
    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    if (params.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }

    const org = world.ensureClubOrgInitialized(clubId);
    const curDate = world.currentDate.toISOString().slice(0, 10);
    const club = world.clubs.find((c) => c.id === clubId);
    const academy = org.academyByClub[clubId];
    if (club && !academy.intakeSeasons.includes(world.currentSeason)) {
      const infra = org.infrastructureByClub[clubId];
      const effects = StaffEngine.computeStaffEffects(org.staffByClub[clubId] ?? [], infra);
      YouthAcademyEngine.runAnnualYouthIntake({
        academy,
        club,
        season: world.currentSeason,
        dateStr: curDate,
        infra,
        staffEffects: effects,
        seed: 1337 + clubId.length * 37,
      });
    }
    const res = YouthAcademyEngine.releaseAcademyPlayer({
      academy,
      playerId: params.playerId,
      dateStr: curDate,
    });

    if (!res.success) {
      throw new Error(`DomainValidation: ${res.reason}`);
    }

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version, { requireNoActiveMatch: true });
    return { success: true, version: newVersion };
  }
}
