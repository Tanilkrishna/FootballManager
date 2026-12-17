import { ManagerReputationEngine, LegacyAchievementsEngine, DifficultyConfigEngine } from '@fbm/engine';
import { CareerService } from './career.service.ts';

export class ManagerCareerService {
  public static async getManagerProfile(saveId: string) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const cs = world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });
    const currentClub = cs.humanManager.currentClubId
      ? world.clubs.find((c) => c.id === cs.humanManager.currentClubId) ?? null
      : null;

    const currentDate = world.currentDate.toISOString().slice(0, 10);
    const reputationBreakdown = ManagerReputationEngine.ensureBreakdown(cs.humanManager, currentDate);
    const hallOfFame = LegacyAchievementsEngine.computeHallOfFameSummary(
      cs.careerHistory,
      cs.achievements,
      cs.humanManager
    );

    return {
      version,
      currentDate,
      currentSeason: world.currentSeason,
      difficulty: DifficultyConfigEngine.normalizeLevel(cs.difficulty),
      hallOfFame,
      humanManager: { ...cs.humanManager, reputationBreakdown },
      currentClub: currentClub
        ? { id: currentClub.id, name: currentClub.name, shortName: currentClub.shortName, reputation: currentClub.reputation }
        : null,
      activeContract: cs.activeContract,
      contractHistory: cs.contractHistory,
      careerHistory: cs.careerHistory,
      achievements: cs.achievements,
      outstandingObligations: cs.outstandingObligations,
    };
  }

  public static async resign(saveId: string, expectedVersion?: number) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (expectedVersion !== undefined && expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${expectedVersion}, current is ${version}.`);
    }
    world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });
    world.resignHumanManager();
    const { version: newVersion } = await CareerService.commitEmploymentMutation(saveId, world, metadata, version);
    return { success: true, version: newVersion, employmentStatus: world.careerState!.humanManager.employmentStatus };
  }

  public static async retire(saveId: string, expectedVersion?: number) {
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    if (expectedVersion !== undefined && expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${expectedVersion}, current is ${version}.`);
    }
    world.getOrHydrateCareerState({
      managerName: metadata.managerName,
      managerNationality: metadata.managerNationality,
      tacticalPhilosophy: metadata.tacticalPhilosophy as any,
      clubId: metadata.clubId,
    });
    world.retireHumanManager();
    const { version: newVersion } = await CareerService.commitEmploymentMutation(saveId, world, metadata, version);
    return { success: true, version: newVersion, employmentStatus: world.careerState!.humanManager.employmentStatus };
  }
}
