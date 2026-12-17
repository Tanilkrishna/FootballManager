import { Fixture, PlayerAttributes, SimPlayer } from '../types/index.js';
import { PlayerProgressionEngine } from '../progression/progression-engine.js';
import {
  ClubInfrastructureState,
  ClubTrainingState,
  IndividualFocusCategory,
  StaffEffectSummary,
  TrainingIntensity,
  TrainingSessionType,
  WeeklyTrainingSchedule,
} from './club-org-types.js';

const FOCUS_ATTR_MAP: Record<IndividualFocusCategory, Array<keyof PlayerAttributes>> = {
  BALANCED: [],
  ATTACKING: ['finishing', 'shotPower', 'offTheBall', 'composure', 'dribbling'],
  PLAYMAKING: ['shortPassing', 'longPassing', 'vision', 'ballControl', 'decisions'],
  DEFENDING: ['marking', 'standingTackle', 'slidingTackle', 'positioning', 'anticipation'],
  PHYSICAL: ['stamina', 'acceleration', 'pace', 'strength', 'agility'],
  GOALKEEPING: ['gkReflexes', 'gkHandling', 'gkPositioning', 'gkDiving', 'gkOneOnOnes'],
};

const DAY_KEYS: Array<keyof Omit<WeeklyTrainingSchedule, 'intensity'>> = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export class TrainingEngine {
  public static createDefaultTrainingState(clubId: string): ClubTrainingState {
    return {
      clubId,
      schedule: {
        monday: 'PHYSICAL',
        tuesday: 'TECHNICAL',
        wednesday: 'TACTICAL',
        thursday: 'TECHNICAL',
        friday: 'MATCH_PREP',
        saturday: 'REST',
        sunday: 'RECOVERY',
        intensity: 'NORMAL',
      },
      tacticalFamiliarity: 58,
      playerPlans: {},
      lastProcessedDate: null,
    };
  }

  public static getEffectiveSessionForDate(
    state: ClubTrainingState,
    dateStr: string,
    clubFixtures: Fixture[]
  ): { session: TrainingSessionType; intensity: TrainingIntensity; autoAdjusted: boolean } {
    const dt = new Date(`${dateStr}T00:00:00Z`);
    const dayKey = DAY_KEYS[dt.getUTCDay()];
    let session = state.schedule[dayKey];
    let intensity = state.schedule.intensity;
    let autoAdjusted = false;

    const tomorrow = new Date(dt.getTime() + 86400000).toISOString().slice(0, 10);

    const hasMatchToday = clubFixtures.some((f) => {
      const fDate = f.scheduledDate instanceof Date
        ? f.scheduledDate.toISOString().slice(0, 10)
        : String(f.scheduledDate).slice(0, 10);
      return fDate === dateStr && f.status !== 'ABANDONED';
    });

    const hasMatchTomorrow = clubFixtures.some((f) => {
      const fDate = f.scheduledDate instanceof Date
        ? f.scheduledDate.toISOString().slice(0, 10)
        : String(f.scheduledDate).slice(0, 10);
      return fDate === tomorrow && f.status !== 'ABANDONED';
    });

    if (hasMatchToday) {
      session = 'REST';
      intensity = 'LIGHT';
      autoAdjusted = true;
    } else if (hasMatchTomorrow && (session === 'PHYSICAL' || intensity === 'INTENSE')) {
      session = 'MATCH_PREP';
      intensity = 'LIGHT';
      autoAdjusted = true;
    }

    return { session, intensity, autoAdjusted };
  }

  /**
   * Processes one day of club training idempotently.
   * Never triggers post-match mutations; feeds PlayerProgressionEngine.applyTrainingXp directly.
   */
  public static processClubDailyTraining(params: {
    state: ClubTrainingState;
    players: SimPlayer[];
    clubFixtures: Fixture[];
    dateStr: string;
    infra: ClubInfrastructureState;
    staffEffects: StaffEffectSummary;
    seed: number;
    lightweightAiMode?: boolean;
  }): {
    processed: boolean;
    session: TrainingSessionType;
    tacticalFamiliarity: number;
    playersDeveloped: number;
  } {
    const {
      state,
      players,
      clubFixtures,
      dateStr,
      infra,
      staffEffects,
      seed,
      lightweightAiMode = false,
    } = params;

    if (state.lastProcessedDate === dateStr) {
      return {
        processed: false,
        session: 'REST',
        tacticalFamiliarity: state.tacticalFamiliarity,
        playersDeveloped: 0,
      };
    }

    state.lastProcessedDate = dateStr;

    const { session, intensity } = this.getEffectiveSessionForDate(state, dateStr, clubFixtures);

    // Tactical familiarity update
    const famGainBase =
      session === 'TACTICAL' ? 1.4 : session === 'MATCH_PREP' ? 0.9 : session === 'TECHNICAL' ? 0.3 : 0;
    const famStaffMult = 1 + staffEffects.tacticalFamiliarityBonusPct / 100;
    if (famGainBase > 0) {
      state.tacticalFamiliarity = Math.min(
        100,
        Math.round((state.tacticalFamiliarity + famGainBase * famStaffMult) * 10) / 10
      );
    }

    if (session === 'REST') {
      return {
        processed: true,
        session,
        tacticalFamiliarity: state.tacticalFamiliarity,
        playersDeveloped: 0,
      };
    }

    const intensityMult = intensity === 'INTENSE' ? 1.3 : intensity === 'LIGHT' ? 0.7 : 1.0;
    const facilityMult = 0.8 + (infra.trainingFacilities / 100) * 0.45; // 0.8x to 1.25x
    const staffTrainingBonus =
      session === 'TECHNICAL'
        ? staffEffects.trainingTechnicalBonusPct
        : session === 'TACTICAL' || session === 'MATCH_PREP'
          ? staffEffects.trainingTacticalBonusPct
          : session === 'PHYSICAL'
            ? staffEffects.trainingPhysicalBonusPct
            : session === 'GOALKEEPING'
              ? staffEffects.trainingGkBonusPct
              : 0;
    const staffMult = 1 + staffTrainingBonus / 100;

    let baseDailyXp =
      session === 'RECOVERY' ? 0.8 : session === 'MATCH_PREP' ? 1.6 : 2.6;
    if (lightweightAiMode) {
      // Same average rate, fewer per-player branch checks
      baseDailyXp *= 0.95;
    }

    let playersDeveloped = 0;

    for (let i = 0; i < players.length; i++) {
      const p = players[i];

      // Injured players cannot perform full training
      if (p.isInjured) {
        if (session === 'RECOVERY' && staffEffects.dailyRecoveryBonusPct > 0) {
          p.condition = Math.min(100, p.condition + 0.5);
        }
        continue;
      }

      // Bounded training workload / recovery effect
      if (session === 'RECOVERY') {
        const recBoost = 1.2 * (1 + staffEffects.dailyRecoveryBonusPct / 100);
        p.condition = Math.min(100, Math.round((p.condition + recBoost) * 10) / 10);
        if (typeof p.cumulativeFatigue === 'number') {
          p.cumulativeFatigue = Math.max(0, Math.round((p.cumulativeFatigue - 1.5) * 10) / 10);
        }
      } else if (session === 'PHYSICAL' || intensity === 'INTENSE') {
        const fatigueDelta = intensity === 'INTENSE' ? 1.8 : 1.0;
        p.condition = Math.max(45, Math.round((p.condition - fatigueDelta) * 10) / 10);
        if (typeof p.cumulativeFatigue === 'number') {
          p.cumulativeFatigue = Math.min(100, Math.round((p.cumulativeFatigue + fatigueDelta * 0.6) * 10) / 10);
        }
      }

      // Maintain match sharpness for squad players
      if (typeof p.matchSharpness === 'number') {
        const sharpGain = session === 'MATCH_PREP' ? 1.5 : 0.6;
        p.matchSharpness = Math.min(100, Math.round((p.matchSharpness + sharpGain) * 10) / 10);
      }

      // Genuine attribute progression via PlayerProgressionEngine
      const plan = state.playerPlans[p.id];
      const focus: IndividualFocusCategory = plan?.focus ?? 'BALANCED';
      const playerIntensityMult =
        plan?.intensity === 'INTENSE' ? 1.2 : plan?.intensity === 'LIGHT' ? 0.8 : intensityMult;
      const preferredAttrs =
        focus !== 'BALANCED'
          ? FOCUS_ATTR_MAP[focus]
          : session === 'GOALKEEPING' && p.primaryPosition === 'GK'
            ? FOCUS_ATTR_MAP.GOALKEEPING
            : undefined;

      const rawXp = baseDailyXp * playerIntensityMult * facilityMult * staffMult;
      const res = PlayerProgressionEngine.applyTrainingXp(
        p,
        rawXp,
        dateStr,
        seed + i * 31,
        preferredAttrs
      );
      if (res.attributeDeltas.length > 0) {
        playersDeveloped++;
      }
      if (plan) {
        plan.lastTrainedDate = dateStr;
      }
    }

    return {
      processed: true,
      session,
      tacticalFamiliarity: state.tacticalFamiliarity,
      playersDeveloped,
    };
  }
}
