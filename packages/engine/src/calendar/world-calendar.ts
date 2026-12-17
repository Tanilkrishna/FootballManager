import { Fixture, SimPlayer } from '../types/index.js';
import { FixtureScheduler } from './fixture-scheduler.js';
import { RecoveryEngine } from './recovery-engine.js';
import { InjuryEngine } from '../injury/injury-engine.js';
import { SeasonCalendar } from './season-calendar.js';
import { DayAdvanceResult, WorldCalendarState } from './types.js';

export class WorldCalendar {
  private _currentDate: Date;
  private _currentSeason: string;
  private calendar: SeasonCalendar;

  constructor(initialDate?: Date, initialSeason?: string, seasonCalendar?: SeasonCalendar) {
    this.calendar = seasonCalendar || new SeasonCalendar();

    if (initialDate) {
      this._currentDate = new Date(initialDate);
    } else {
      // Default kickoff start: August 16, 2024
      this._currentDate = new Date(Date.UTC(2024, 7, 16, 0, 0, 0));
    }

    this._currentSeason =
      initialSeason || this.calendar.getSeasonForDate(this._currentDate);
  }

  public get currentDate(): Date {
    return new Date(this._currentDate);
  }

  public get currentSeason(): string {
    return this._currentSeason;
  }

  public get seasonCalendar(): SeasonCalendar {
    return this.calendar;
  }

  /**
   * Advances the simulation by exactly one calendar day.
   */
  public advanceDay(
    allFixtures: Fixture[] = [],
    allPlayers: SimPlayer[] = [],
    options?: {
      clubMedicalBonusPct?: Map<string, number>;
      preIndexedFixturesToday?: Fixture[];
      activePlayers?: SimPlayer[];
    }
  ): DayAdvanceResult {
    // Advance date by 24 hours (1 day)
    this._currentDate = new Date(this._currentDate.getTime() + 24 * 60 * 60 * 1000);

    // Update season if transitioned
    this._currentSeason = this.calendar.getSeasonForDate(this._currentDate);

    const playersToProcess = options?.activePlayers ?? allPlayers;

    // 1. Advance Injury Healing on Calendar Days (with deterministic Medical/Physio acceleration)
    const recovering: SimPlayer[] = [];
    if (playersToProcess.length > 0) {
      const dayNum = Math.floor(this._currentDate.getTime() / 86_400_000);
      for (let i = 0; i < playersToProcess.length; i++) {
        const player = playersToProcess[i];
        if (player.isRetired) continue;
        if (player.activeInjury || player.isInjured) {
          let healDays = 1;
          const medPct = player.clubId ? Math.max(0, Math.min(25, options?.clubMedicalBonusPct?.get(player.clubId) ?? 0)) : 0;
          const rem = player.activeInjury?.daysRemaining ?? player.injuryDaysRemaining ?? 0;
          if (medPct > 0 && rem > 1) {
            const stride = Math.max(4, Math.round(100 / medPct));
            if (dayNum % stride === 0) {
              healDays = 2;
            }
          }
          InjuryEngine.advanceDay(player, healDays);
          recovering.push(player);
        } else if (
          (player.condition ?? 100) < 100 ||
          (player.cumulativeFatigue ?? 0) > 0 ||
          (player.matchSharpness !== null && player.matchSharpness !== undefined)
        ) {
          recovering.push(player);
        }
      }
    }

    // 2. Simulate Player Recovery
    let recoveredCount = 0;
    if (recovering.length > 0) {
      const recoveryResults = RecoveryEngine.simulateDayRecovery(recovering, 1, options?.clubMedicalBonusPct);
      for (let i = 0; i < recoveryResults.length; i++) {
        if (recoveryResults[i].recoveredAmount > 0) recoveredCount++;
      }
    }

    // 2. Check Matchday and get fixtures for today
    const fixturesToday = options?.preIndexedFixturesToday
      ?? FixtureScheduler.getFixturesForDay(allFixtures, this._currentDate);
    const isMatchday = fixturesToday.length > 0;

    // 3. Calendar Status Checks
    const isTransferOpen = this.calendar.isTransferWindowOpen(this._currentDate, this._currentSeason);
    const activeWindow = this.calendar.getActiveTransferWindow(this._currentDate, this._currentSeason);
    const isDeadline = this.calendar.isDeadlineDay(this._currentDate, this._currentSeason);
    const isIntBreak = this.calendar.isInternationalBreak(this._currentDate, this._currentSeason);
    const activeIntBreak = this.calendar.getActiveInternationalBreak(this._currentDate, this._currentSeason);

    return {
      currentDate: new Date(this._currentDate),
      currentSeason: this._currentSeason,
      isMatchday,
      fixturesToday,
      isTransferWindowOpen: isTransferOpen,
      activeTransferWindow: activeWindow,
      isDeadlineDay: isDeadline,
      isInternationalBreak: isIntBreak,
      activeInternationalBreak: activeIntBreak,
      playersRecoveredCount: recoveredCount,
    };
  }

  /**
   * Advances the calendar day by day until a day with scheduled fixtures is reached.
   */
  public advanceToNextMatchday(
    allFixtures: Fixture[],
    allPlayers: SimPlayer[] = [],
    maxDaysLimit: number = 60
  ): { daysAdvanced: number; result: DayAdvanceResult } {
    let daysAdvanced = 0;
    let lastResult: DayAdvanceResult | null = null;

    while (daysAdvanced < maxDaysLimit) {
      const result = this.advanceDay(allFixtures, allPlayers);
      daysAdvanced++;
      lastResult = result;

      if (result.isMatchday) {
        return { daysAdvanced, result };
      }
    }

    if (!lastResult) {
      lastResult = {
        currentDate: new Date(this._currentDate),
        currentSeason: this._currentSeason,
        isMatchday: false,
        fixturesToday: [],
        isTransferWindowOpen: this.calendar.isTransferWindowOpen(this._currentDate),
        activeTransferWindow: this.calendar.getActiveTransferWindow(this._currentDate),
        isDeadlineDay: this.calendar.isDeadlineDay(this._currentDate),
        isInternationalBreak: this.calendar.isInternationalBreak(this._currentDate),
        activeInternationalBreak: this.calendar.getActiveInternationalBreak(this._currentDate),
        playersRecoveredCount: 0,
      };
    }

    return { daysAdvanced, result: lastResult };
  }

  /**
   * Gets fixtures scheduled for today.
   */
  public getFixturesForToday(allFixtures: Fixture[]): Fixture[] {
    return FixtureScheduler.getFixturesForDay(allFixtures, this._currentDate);
  }

  /**
   * Serializes current calendar state for persistence.
   */
  public serializeState(): WorldCalendarState {
    return {
      currentDate: this._currentDate.toISOString(),
      currentSeason: this._currentSeason,
    };
  }

  /**
   * Restores calendar state from saved state.
   */
  public loadState(state: WorldCalendarState): void {
    this._currentDate = new Date(state.currentDate);
    this._currentSeason = state.currentSeason;
  }
}
