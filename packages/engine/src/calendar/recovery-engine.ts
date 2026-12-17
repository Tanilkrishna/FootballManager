import { Fixture, SimPlayer } from '../types/index.js';
import { InjuryEngine } from '../injury/injury-engine.js';
import {
  CongestionCheckResult,
  MatchConditionDecayOptions,
  PlayerRecoveryResult,
} from './types.js';

export class RecoveryEngine {
  /**
   * Calculates the maximum recoverable condition ceiling based on chronic cumulative fatigue.
   * Higher cumulative fatigue lowers the condition ceiling, preventing full recovery until rested.
   * Returns a value in range [60, 100].
   */
  public static getConditionCeiling(cumulativeFatigue: number): number {
    const clampedFatigue = Math.max(0, Math.min(100, cumulativeFatigue || 0));
    // Each point of chronic fatigue lowers condition ceiling by 0.4%, down to minimum ceiling of 60%
    return Math.max(60, Math.min(100, 100 - Math.round(clampedFatigue * 0.4)));
  }

  /**
   * Applies daily condition recovery, chronic fatigue dissipation, and inactivity sharpness decay to players.
   * Recovery is bounded by the player's chronic fatigue condition ceiling and scaled by naturalFitness.
   */
  public static simulateDayRecovery(
    players: SimPlayer[],
    days: number = 1,
    clubMedicalBonusPct?: Map<string, number>
  ): PlayerRecoveryResult[] {
    const results: PlayerRecoveryResult[] = [];
    const effectiveDays = Math.max(0, days);

    for (const player of players) {
      const prevCondition = typeof player.condition === 'number' && Number.isFinite(player.condition)
        ? player.condition
        : 100;
      const prevFatigue = typeof player.cumulativeFatigue === 'number' && Number.isFinite(player.cumulativeFatigue)
        ? player.cumulativeFatigue
        : 0;
      const prevSharpness = player.matchSharpness !== undefined ? player.matchSharpness : null;
      const naturalFitness = player.attributes?.naturalFitness ?? 50;

      // 1. Chronic Fatigue Dissipation on non-match rest days
      // Base dissipation 6% per day; scaled by naturalFitness (range 3% - 12% per day)
      const dailyFatigueDissipation = Math.max(3, Math.min(12, 6 + (naturalFitness - 50) * 0.08));
      const totalDissipation = Math.round(dailyFatigueDissipation * effectiveDays);
      const newFatigue = Math.max(0, Math.min(100, prevFatigue - totalDissipation));
      player.cumulativeFatigue = newFatigue;

      // 2. Condition Ceiling based on chronic fatigue and injury state
      const fatigueCeiling = this.getConditionCeiling(newFatigue);
      const injuryCeiling = InjuryEngine.getConditionCeiling(player);
      const conditionCeiling = Math.min(fatigueCeiling, injuryCeiling);

      // 3. Condition Recovery towards ceiling (bounded by Medical Facilities + Head Physio bonus [0, 25%])
      // Base recovery 18% per day; scaled by naturalFitness (range 10% - 25% per day)
      const bonusPct = player.clubId ? Math.max(0, Math.min(25, clubMedicalBonusPct?.get(player.clubId) ?? 0)) : 0;
      const dailyConditionRate = Math.max(10, Math.min(32, (18 + (naturalFitness - 50) * 0.12) * (1 + bonusPct / 100)));
      const totalRecovery = dailyConditionRate * effectiveDays;
      let newCondition = prevCondition;
      if (prevCondition < conditionCeiling) {
        newCondition = Math.min(conditionCeiling, Math.round(prevCondition + totalRecovery));
      } else if (prevCondition > conditionCeiling) {
        newCondition = conditionCeiling;
      }
      player.condition = Math.max(0, Math.min(100, newCondition));

      // 4. Inactivity Match Sharpness Decay
      // Unmigrated legacy saves with null sharpness remain null without fabrication
      let newSharpness = prevSharpness;
      if (prevSharpness !== null && prevSharpness !== undefined) {
        // Daily sharpness decay: 1.0 point per day of inactivity down to floor of 35
        const sharpnessDecay = Math.round(1.0 * effectiveDays);
        newSharpness = Math.max(35, Math.min(100, prevSharpness - sharpnessDecay));
        player.matchSharpness = newSharpness;
      }

      results.push({
        playerId: player.id,
        previousCondition: prevCondition,
        newCondition: player.condition,
        recoveredAmount: player.condition - prevCondition,
        naturalFitness,
        conditionCeiling,
        previousFatigue: prevFatigue,
        newFatigue,
        fatigueDissipated: prevFatigue - newFatigue,
        previousSharpness: prevSharpness,
        newSharpness,
        sharpnessDelta: newSharpness !== null && prevSharpness !== null ? newSharpness - prevSharpness : 0,
      });
    }

    return results;
  }

  /**
   * Calculates condition loss incurred from playing match minutes under specific tactical instructions.
   */
  public static calculateMatchConditionDecay(
    player: SimPlayer,
    minutesPlayed: number,
    tacticalOptions?: MatchConditionDecayOptions
  ): number {
    if (minutesPlayed <= 0) return 0;

    const tempoMultiplier = tacticalOptions?.tempo === 'FAST'
      ? 1.15
      : tacticalOptions?.tempo === 'SLOW'
      ? 0.85
      : 1.0;
    const pressingMultiplier = tacticalOptions?.pressingIntensity === 'HIGH'
      ? 1.12
      : tacticalOptions?.pressingIntensity === 'LOW'
      ? 0.90
      : 1.0;

    const stamina = player.attributes?.stamina ?? 70;
    const staminaFactor = Math.max(0.5, stamina / 100);
    // Base 90-min decay ~25%, adjusted by stamina, tempo, and pressing intensity
    const base90Decay = 25.0 / staminaFactor;
    const minutesFactor = Math.min(120, minutesPlayed) / 90;
    const totalDecay = base90Decay * minutesFactor * tempoMultiplier * pressingMultiplier;

    return Math.round(totalDecay * 10) / 10;
  }

  /**
   * Calculates cumulative chronic fatigue accumulated from playing a match.
   * Accounts for minutes played, fixture congestion (<48h or <72h rest), age, and natural fitness.
   */
  public static calculateMatchFatigueAccumulation(
    player: SimPlayer,
    minutesPlayed: number,
    fixtureDate?: Date | string,
    clubFixtures?: Fixture[]
  ): number {
    if (minutesPlayed <= 0) return 0;

    // Base fatigue from a full 90-minute match: 14 points
    const baseFatigue = 14.0 * (Math.min(120, minutesPlayed) / 90);

    // Congestion multiplier: rest hours from nearest preceding fixture
    let congestionMultiplier = 1.0;
    if (fixtureDate && clubFixtures && player.clubId) {
      const targetTime = typeof fixtureDate === 'string'
        ? new Date(fixtureDate).getTime()
        : fixtureDate.getTime();

      let minPrecedingHours = Infinity;
      for (const f of clubFixtures) {
        if (f.homeClubId !== player.clubId && f.awayClubId !== player.clubId) continue;
        if (f.status === 'POSTPONED' || f.status === 'CANCELLED') continue;
        const fTime = new Date(f.scheduledDate).getTime();
        if (fTime < targetTime) {
          const diffHours = (targetTime - fTime) / (1000 * 60 * 60);
          if (diffHours < minPrecedingHours) {
            minPrecedingHours = diffHours;
          }
        }
      }

      if (minPrecedingHours < 48) {
        congestionMultiplier = 1.50; // Severe congestion (<48h) +50% fatigue accumulation
      } else if (minPrecedingHours < 72) {
        congestionMultiplier = 1.25; // Moderate congestion (48-72h) +25% fatigue accumulation
      }
    }

    // Age multiplier: veterans accumulate chronic fatigue faster
    const age = player.age ?? 25;
    let ageMultiplier = 1.0;
    if (age <= 23) {
      ageMultiplier = 0.90;
    } else if (age <= 28) {
      ageMultiplier = 1.00;
    } else if (age <= 32) {
      ageMultiplier = 1.25;
    } else {
      ageMultiplier = 1.50;
    }

    // Natural fitness & stamina mitigation
    const naturalFitness = player.attributes?.naturalFitness ?? 50;
    const stamina = player.attributes?.stamina ?? 70;
    const enduranceFactor = Math.max(
      0.65,
      Math.min(1.35, 1.0 - ((naturalFitness - 50) * 0.005 + (stamina - 50) * 0.003))
    );

    const rawFatigue = baseFatigue * congestionMultiplier * ageMultiplier * enduranceFactor;
    return Math.max(1, Math.min(35, Math.round(rawFatigue)));
  }

  /**
   * Calculates match sharpness gained from competitive match involvement.
   * Full 90 minutes awards +15 sharpness; substitutes scale proportionally.
   */
  public static calculateMatchSharpnessGain(
    _player: SimPlayer,
    minutesPlayed: number
  ): number {
    if (minutesPlayed <= 0) return 0;
    const minutesFactor = Math.min(120, minutesPlayed) / 90;
    return Math.max(1, Math.min(20, Math.round(15 * minutesFactor)));
  }

  /**
   * Calculates rest hours between two dates.
   */
  public static getRestHours(earlier: Date, later: Date): number {
    const diffMs = later.getTime() - earlier.getTime();
    return Math.max(0, diffMs / (1000 * 60 * 60));
  }

  /**
   * Checks fixture congestion for a club on a target match date against all scheduled/completed fixtures.
   */
  public static checkCongestion(
    clubId: string,
    targetDate: Date,
    fixtures: Fixture[]
  ): CongestionCheckResult {
    const targetTime = targetDate.getTime();
    let minRestHours = Infinity;
    let conflictingFixture: Fixture | undefined;

    // Find club fixtures in proximity
    const clubFixtures = fixtures.filter(
      f =>
        f.status !== 'POSTPONED' &&
        f.status !== 'CANCELLED' &&
        (f.homeClubId === clubId || f.awayClubId === clubId)
    );

    for (const f of clubFixtures) {
      const fTime = new Date(f.scheduledDate).getTime();
      if (fTime === targetTime) continue; // Same match

      const diffHours = Math.abs(targetTime - fTime) / (1000 * 60 * 60);
      if (diffHours < minRestHours) {
        minRestHours = diffHours;
        conflictingFixture = f;
      }
    }

    if (minRestHours === Infinity) {
      return {
        hasConflict: false,
        severity: 'NONE',
        restHours: 168, // Default 1 week
      };
    }

    if (minRestHours < 48) {
      return {
        hasConflict: true,
        severity: 'SEVERE',
        restHours: Math.round(minRestHours * 10) / 10,
        conflictingFixture,
      };
    } else if (minRestHours < 72) {
      return {
        hasConflict: true,
        severity: 'MODERATE',
        restHours: Math.round(minRestHours * 10) / 10,
        conflictingFixture,
      };
    }

    return {
      hasConflict: false,
      severity: 'NONE',
      restHours: Math.round(minRestHours * 10) / 10,
      conflictingFixture,
    };
  }
}
