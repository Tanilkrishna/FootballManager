import type { SimPlayer } from '../types/index.js';
import { PersonalityEngine, type PersonalityEventType } from '../personality/index.js';
import type { HappinessCategory, HappinessReason, PlayerHappinessState, VisibleHappinessSummary } from './types.js';

const clamp = (val: number, min = 0, max = 100): number =>
  Math.max(min, Math.min(max, Math.round(val)));

const MAX_REASONS = 12;
const MAX_EVENT_KEYS = 60;

function addDaysIso(dateStr: string, days: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return d.toISOString().slice(0, 10);
}

export class MoraleEngine {
  public static readonly DEFAULT_SCORE = 70;

  public static ensureHappinessState(player: SimPlayer, currentDate: string = '2024-09-01'): PlayerHappinessState {
    if (!player.happiness) {
      const baseMorale =
        typeof player.morale === 'number' && Number.isFinite(player.morale)
          ? clamp(player.morale)
          : this.DEFAULT_SCORE;
      player.happiness = {
        longTermHappiness: baseMorale,
        clubSatisfaction: 70,
        playingTimeSatisfaction: 70,
        contractSatisfaction: 70,
        managerRelationshipScore: 65,
        dressingRoomSatisfaction: 68,
        reasons: [],
        activeConcerns: [],
        processedEventKeys: [],
        lastDailyTickDate: currentDate,
      };
    }
    if (typeof player.morale !== 'number' || !Number.isFinite(player.morale)) {
      player.morale = this.DEFAULT_SCORE;
    }
    return player.happiness;
  }

  /**
   * Applies a deduplicated, bounded, personality-modulated morale & happiness event.
   */
  public static applyEvent(params: {
    player: SimPlayer;
    eventKey: string;
    category: HappinessCategory;
    label: string;
    baseShortTermDelta: number;
    baseLongTermDelta?: number;
    currentDate: string;
    decayDays?: number;
    personalityEvent?: PersonalityEventType;
  }): boolean {
    const {
      player,
      eventKey,
      category,
      label,
      baseShortTermDelta,
      baseLongTermDelta = Math.round(baseShortTermDelta * 0.4),
      currentDate,
      decayDays = 14,
      personalityEvent,
    } = params;

    const state = this.ensureHappinessState(player, currentDate);
    if (state.processedEventKeys.includes(eventKey)) {
      return false;
    }

    const pMod = personalityEvent
      ? PersonalityEngine.calculateDecisionResponse(player.personality, personalityEvent)
      : 1.0;

    // Bound individual event impact to prevent single-event collapse or inflation
    const shortDelta = Math.max(-12, Math.min(12, Math.round(baseShortTermDelta * pMod)));
    const longDelta = Math.max(-8, Math.min(8, Math.round(baseLongTermDelta * pMod)));

    player.morale = clamp((player.morale ?? this.DEFAULT_SCORE) + shortDelta, 0, 100);

    switch (category) {
      case 'PLAYING_TIME':
        state.playingTimeSatisfaction = clamp(state.playingTimeSatisfaction + longDelta, 5, 98);
        break;
      case 'CONTRACT':
        state.contractSatisfaction = clamp(state.contractSatisfaction + longDelta, 5, 98);
        break;
      case 'MANAGER':
      case 'PROMISE':
        state.managerRelationshipScore = clamp(state.managerRelationshipScore + longDelta, 5, 98);
        break;
      case 'DRESSING_ROOM':
        state.dressingRoomSatisfaction = clamp(state.dressingRoomSatisfaction + longDelta, 5, 98);
        break;
      case 'MATCH_RESULT':
      case 'PERFORMANCE':
      case 'ACHIEVEMENT':
      case 'INJURY':
        state.clubSatisfaction = clamp(state.clubSatisfaction + Math.round(longDelta * 0.5), 5, 98);
        break;
    }

    this.recomputeLongTermHappiness(state);

    const reason: HappinessReason = {
      id: `hr_${currentDate}_${state.reasons.length + 1}`,
      eventKey,
      category,
      label,
      delta: shortDelta !== 0 ? shortDelta : longDelta,
      date: currentDate,
      expiresDate: addDaysIso(currentDate, decayDays),
    };
    state.reasons.unshift(reason);
    if (state.reasons.length > MAX_REASONS) {
      state.reasons.length = MAX_REASONS;
    }

    state.processedEventKeys.push(eventKey);
    if (state.processedEventKeys.length > MAX_EVENT_KEYS) {
      state.processedEventKeys.shift();
    }

    this.refreshConcerns(state);
    return true;
  }

  /**
   * Daily morale & happiness recovery toward equilibrium + reason expiration.
   * Prevents permanent 0-morale traps and 100-morale inflation.
   */
  public static processDailyTick(
    player: SimPlayer,
    currentDate: string,
    dressingRoomAtmosphere?: number
  ): void {
    const state = this.ensureHappinessState(player, currentDate);
    if (state.lastDailyTickDate === currentDate) return;

    // Expire decayed reasons
    state.reasons = state.reasons.filter((r) => r.expiresDate > currentDate);

    // Sync dressing-room satisfaction gently toward club atmosphere
    if (typeof dressingRoomAtmosphere === 'number') {
      const diff = dressingRoomAtmosphere - state.dressingRoomSatisfaction;
      state.dressingRoomSatisfaction = clamp(
        state.dressingRoomSatisfaction + Math.sign(diff) * Math.min(2, Math.abs(diff) * 0.15)
      );
    }

    // Short-term morale drifts toward long-term happiness (weighted with equilibrium 65)
    const targetMorale = Math.round(state.longTermHappiness * 0.75 + 65 * 0.25);
    const curMorale = player.morale ?? this.DEFAULT_SCORE;
    if (curMorale < targetMorale) {
      player.morale = Math.min(targetMorale, curMorale + 1);
    } else if (curMorale > targetMorale) {
      player.morale = Math.max(targetMorale, curMorale - 1);
    }

    // Gentle equilibrium recovery for sub-dimensions
    const drift = (val: number, eq: number) =>
      val < eq ? Math.min(eq, val + 0.3) : val > eq ? Math.max(eq, val - 0.2) : val;

    state.clubSatisfaction = Math.round(drift(state.clubSatisfaction, 68) * 10) / 10;
    state.contractSatisfaction = Math.round(drift(state.contractSatisfaction, 68) * 10) / 10;

    this.recomputeLongTermHappiness(state);
    this.refreshConcerns(state);
    state.lastDailyTickDate = currentDate;
  }

  public static recomputeLongTermHappiness(state: PlayerHappinessState): void {
    const weighted =
      state.playingTimeSatisfaction * 0.30 +
      state.contractSatisfaction * 0.20 +
      state.managerRelationshipScore * 0.20 +
      state.clubSatisfaction * 0.15 +
      state.dressingRoomSatisfaction * 0.15;
    state.longTermHappiness = clamp(weighted, 5, 98);
  }

  public static refreshConcerns(state: PlayerHappinessState): void {
    const concerns: string[] = [];
    if (state.playingTimeSatisfaction < 45) {
      concerns.push('Unhappy with current playing time');
    }
    if (state.contractSatisfaction < 45) {
      concerns.push('Feels contract terms do not reflect squad standing');
    }
    if (state.managerRelationshipScore < 42) {
      concerns.push('Strained working relationship with manager');
    }
    if (state.dressingRoomSatisfaction < 42) {
      concerns.push('Unsettled by dressing-room atmosphere');
    }
    state.activeConcerns = concerns;
  }

  public static getVisibleSummary(player: SimPlayer, currentDate: string = '2024-09-01'): VisibleHappinessSummary {
    const state = this.ensureHappinessState(player, currentDate);
    const shortMorale = clamp(player.morale ?? this.DEFAULT_SCORE);
    const longHappy = clamp(state.longTermHappiness);

    const labelFor = (val: number) =>
      val >= 82 ? 'Superb' : val >= 68 ? 'Good' : val >= 50 ? 'Content' : val >= 35 ? 'Low' : 'Very Low';

    return {
      shortTermMorale: shortMorale,
      moraleLabel: labelFor(shortMorale),
      longTermHappiness: longHappy,
      happinessLabel: labelFor(longHappy),
      dimensions: {
        clubSatisfaction: Math.round(state.clubSatisfaction),
        playingTimeSatisfaction: Math.round(state.playingTimeSatisfaction),
        contractSatisfaction: Math.round(state.contractSatisfaction),
        managerRelationship: Math.round(state.managerRelationshipScore),
        dressingRoomSatisfaction: Math.round(state.dressingRoomSatisfaction),
      },
      mainReasons: state.reasons.slice(0, 6).map((r) => ({
        label: r.label,
        category: r.category,
        delta: r.delta,
        date: r.date,
      })),
      activeConcerns: state.activeConcerns,
    };
  }
}
