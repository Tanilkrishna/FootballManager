import { StaffEngine } from '@fbm/engine';
import type {
  IndividualFocusCategory,
  TrainingIntensity,
  WeeklyTrainingSchedule,
} from '@fbm/engine';
import { CareerService } from './career.service.ts';

export class TrainingService {
  public static async getTrainingOverview(saveId: string) {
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
        training: null,
        effects: null,
        players: [],
      };
    }

    const clubId = metadata.clubId;
    const club = world.clubs.find((c) => c.id === clubId) ?? null;
    const org = world.ensureClubOrgInitialized(clubId);
    const training = org.trainingByClub[clubId];
    const infra = org.infrastructureByClub[clubId];
    const effects = StaffEngine.computeStaffEffects(org.staffByClub[clubId] ?? [], infra);

    const players = world.players
      .filter((p) => p.clubId === clubId)
      .map((p) => ({
        id: p.id,
        name: p.name,
        primaryPosition: p.primaryPosition,
        overallRating: p.overallRating,
        potentialRating: p.potentialRating,
        condition: p.condition,
        cumulativeFatigue: p.cumulativeFatigue ?? 0,
        matchSharpness: p.matchSharpness ?? 70,
        progressionXp: p.progressionXp ?? 0,
        isInjured: Boolean(p.isInjured),
        plan: training.playerPlans[p.id] ?? {
          playerId: p.id,
          focus: 'BALANCED' as IndividualFocusCategory,
          intensity: training.schedule.intensity,
        },
      }));

    return {
      version,
      employmentStatus: cs.humanManager.employmentStatus,
      club: club ? { id: club.id, name: club.name, shortName: club.shortName } : null,
      training,
      effects,
      players,
    };
  }

  public static async updateTraining(
    saveId: string,
    params: {
      schedule?: WeeklyTrainingSchedule;
      playerPlan?: { playerId: string; focus: IndividualFocusCategory; intensity: TrainingIntensity };
      expectedVersion?: number;
    }
  ) {
    const VALID_SESSIONS = new Set(['TACTICAL', 'TECHNICAL', 'PHYSICAL', 'GOALKEEPING', 'RECOVERY', 'REST', 'MATCH_PREP']);
    const VALID_INTENSITIES = new Set(['LIGHT', 'NORMAL', 'INTENSE']);
    const VALID_FOCUSES = new Set(['BALANCED', 'ATTACKING', 'PLAYMAKING', 'DEFENDING', 'PHYSICAL', 'GOALKEEPING']);

    if (params.schedule) {
      if (!VALID_INTENSITIES.has(params.schedule.intensity)) {
        throw new Error('DomainValidation: Invalid training intensity.');
      }
      for (const day of ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const) {
        if (!VALID_SESSIONS.has(params.schedule[day])) {
          throw new Error(`DomainValidation: Invalid training session for ${day}.`);
        }
      }
    }
    if (params.playerPlan) {
      if (!VALID_FOCUSES.has(params.playerPlan.focus) || !VALID_INTENSITIES.has(params.playerPlan.intensity)) {
        throw new Error('DomainValidation: Invalid player training focus or intensity.');
      }
    }

    await CareerService.assertNoActiveMatchOrPostMatch(saveId);
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const clubId = CareerService.requireClubId(metadata);
    if (params.expectedVersion !== undefined && params.expectedVersion !== version) {
      throw new Error(`ConcurrencyConflict: Expected save version ${params.expectedVersion}, current is ${version}.`);
    }

    const org = world.ensureClubOrgInitialized(clubId);
    const training = org.trainingByClub[clubId];

    if (params.schedule) {
      training.schedule = { ...params.schedule };
    }
    if (params.playerPlan) {
      const ownsPlayer = world.players.some(
        (p) => p.id === params.playerPlan!.playerId && p.clubId === clubId
      );
      if (!ownsPlayer) {
        throw new Error('DomainValidation: Player does not belong to your club.');
      }
      training.playerPlans[params.playerPlan.playerId] = {
        ...params.playerPlan,
      };
    }

    const { version: newVersion } = await CareerService.saveCareerWorld(saveId, world, metadata, version, { requireNoActiveMatch: true });
    return { success: true, version: newVersion, training };
  }
}
