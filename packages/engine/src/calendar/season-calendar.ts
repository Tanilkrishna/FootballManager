import { Fixture } from '../types/index.js';
import {
  InternationalBreak,
  MatchSlot,
  SeasonSchedule,
  SlotType,
  TransferWindow,
} from './types.js';

export class SeasonCalendar {
  private schedules: Map<string, SeasonSchedule> = new Map();

  constructor() {
    // Pre-register calibrated real-world 2024/2025 season
    this.registerSeasonSchedule(this.buildDefaultSchedule('2024/2025', 2024));
  }

  /**
   * Registers a custom or pre-configured season schedule.
   */
  public registerSeasonSchedule(schedule: SeasonSchedule): void {
    this.schedules.set(schedule.season, schedule);
  }

  /**
   * Retrieves schedule for a given season. If not explicitly registered, generates a calibrated real-world schedule.
   */
  public getSeasonSchedule(season: string): SeasonSchedule {
    let schedule = this.schedules.get(season);
    if (!schedule) {
      const startYear = parseInt(season.split('/')[0], 10);
      if (isNaN(startYear)) {
        throw new Error(`Invalid season format: "${season}". Expected format "YYYY/YYYY+1" (e.g. "2024/2025")`);
      }
      schedule = this.buildDefaultSchedule(season, startYear);
      this.schedules.set(season, schedule);
    }
    return schedule;
  }

  /**
   * Determines whether the transfer window is active on a given date.
   */
  public isTransferWindowOpen(date: Date, season?: string): boolean {
    const s = season ? this.getSeasonSchedule(season) : this.getScheduleForDate(date);
    if (!s) return false;

    const time = date.getTime();
    return s.transferWindows.some(
      tw => time >= tw.startDate.getTime() && time <= tw.endDate.getTime()
    );
  }

  /**
   * Gets the active transfer window object for a date, if any.
   */
  public getActiveTransferWindow(date: Date, season?: string): TransferWindow | null {
    const s = season ? this.getSeasonSchedule(season) : this.getScheduleForDate(date);
    if (!s) return null;

    const time = date.getTime();
    return (
      s.transferWindows.find(
        tw => time >= tw.startDate.getTime() && time <= tw.endDate.getTime()
      ) || null
    );
  }

  /**
   * Checks if date is the final 24 hours of an active transfer window (Deadline Day).
   */
  public isDeadlineDay(date: Date, season?: string): boolean {
    const window = this.getActiveTransferWindow(date, season);
    if (!window) return false;

    const deadlineStart = new Date(window.endDate.getTime() - 24 * 60 * 60 * 1000);
    return date.getTime() >= deadlineStart.getTime() && date.getTime() <= window.endDate.getTime();
  }

  /**
   * Checks if the date falls inside a FIFA international break window.
   */
  public isInternationalBreak(date: Date, season?: string): boolean {
    const s = season ? this.getSeasonSchedule(season) : this.getScheduleForDate(date);
    if (!s) return false;

    const time = date.getTime();
    return s.internationalBreaks.some(
      ib => time >= ib.startDate.getTime() && time <= ib.endDate.getTime()
    );
  }

  /**
   * Gets the active international break for a date, if any.
   */
  public getActiveInternationalBreak(date: Date, season?: string): InternationalBreak | null {
    const s = season ? this.getSeasonSchedule(season) : this.getScheduleForDate(date);
    if (!s) return null;

    const time = date.getTime();
    return (
      s.internationalBreaks.find(
        ib => time >= ib.startDate.getTime() && time <= ib.endDate.getTime()
      ) || null
    );
  }

  /**
   * Determines the season string corresponding to a date.
   */
  public getSeasonForDate(date: Date): string {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth(); // 0-indexed: 0 = Jan, 6 = July
    // European seasons run from July (month 6) of year Y to June (month 5) of year Y+1
    if (month >= 6) {
      return `${year}/${year + 1}`;
    } else {
      return `${year - 1}/${year}`;
    }
  }

  /**
   * Generates all potential matchday slots across a full season.
   */
  public getMatchSlotsForSeason(season: string): MatchSlot[] {
    const schedule = this.getSeasonSchedule(season);
    const slots: MatchSlot[] = [];

    const cur = new Date(schedule.leagueKickoffDate);
    // Align to start of day UTC
    cur.setUTCHours(0, 0, 0, 0);

    const end = new Date(schedule.leagueConclusionDate);
    end.setUTCHours(23, 59, 59, 999);

    while (cur.getTime() <= end.getTime()) {
      const dayOfWeek = cur.getUTCDay(); // 0 = Sun, 2 = Tue, 3 = Wed, 4 = Thu, 6 = Sat
      const isIntBreak = this.isInternationalBreak(cur, season);

      if (dayOfWeek === 6 || dayOfWeek === 0) {
        // Weekend Slot: Saturday / Sunday
        slots.push({
          date: new Date(cur.getTime() + (dayOfWeek === 6 ? 15 : 16) * 3600000), // 15:00 or 16:00 UTC
          slotType: 'WEEKEND',
          allowsDomestic: !isIntBreak,
          allowsContinental: false,
        });
      } else if (dayOfWeek === 2 || dayOfWeek === 3) {
        // Midweek Tuesday / Wednesday: UEFA CL / Domestic Cup
        slots.push({
          date: new Date(cur.getTime() + 19 * 3600000 + 45 * 60000), // 19:45 UTC
          slotType: 'MIDWEEK',
          allowsDomestic: !isIntBreak,
          allowsContinental: !isIntBreak,
        });
      } else if (dayOfWeek === 4) {
        // Midweek Thursday: UEFA EL / Conference League / Reserve
        slots.push({
          date: new Date(cur.getTime() + 20 * 3600000), // 20:00 UTC
          slotType: 'MIDWEEK',
          allowsDomestic: !isIntBreak,
          allowsContinental: !isIntBreak,
        });
      }

      cur.setUTCDate(cur.getUTCDate() + 1);
    }

    return slots;
  }

  /**
   * Finds the earliest valid date for rescheduling a fixture between two clubs.
   * Respects:
   * 1. Minimum 48 hours (ideally 72 hours) rest between any existing matches for both clubs.
   * 2. No domestic matches during FIFA international breaks.
   * 3. Must be before the season conclusion date.
   */
  public findNextAvailableSlot(
    clubAId: string,
    clubBId: string,
    fromDate: Date,
    fixtures: Fixture[],
    preferredSlotType?: SlotType
  ): Date | null {
    const season = this.getSeasonForDate(fromDate);
    const schedule = this.getSeasonSchedule(season);
    const slots = this.getMatchSlotsForSeason(season);

    const fromTime = fromDate.getTime();
    const candidateSlots = slots.filter(s => {
      if (s.date.getTime() <= fromTime) return false;
      if (!s.allowsDomestic) return false;
      if (preferredSlotType && s.slotType !== preferredSlotType) return false;
      return true;
    });

    const relevantFixtures = fixtures.filter(
      f =>
        f.status !== 'POSTPONED' &&
        f.status !== 'CANCELLED' &&
        (f.homeClubId === clubAId ||
          f.awayClubId === clubAId ||
          f.homeClubId === clubBId ||
          f.awayClubId === clubBId)
    );

    const MIN_REST_MS = 48 * 3600 * 1000; // 48 hours minimum

    for (const slot of candidateSlots) {
      const slotTime = slot.date.getTime();

      // Check conflict with existing matches of either club
      const hasConflict = relevantFixtures.some(f => {
        const fixtureTime = new Date(f.scheduledDate).getTime();
        return Math.abs(slotTime - fixtureTime) < MIN_REST_MS;
      });

      if (!hasConflict && slotTime <= schedule.leagueConclusionDate.getTime()) {
        return slot.date;
      }
    }

    // Fallback: search any valid day (even reserve) if preferred slot wasn't found
    if (preferredSlotType) {
      return this.findNextAvailableSlot(clubAId, clubBId, fromDate, fixtures, undefined);
    }

    return null;
  }

  private getScheduleForDate(date: Date): SeasonSchedule {
    const season = this.getSeasonForDate(date);
    return this.getSeasonSchedule(season);
  }

  /**
   * Generates a calibrated standard European football season schedule.
   */
  private buildDefaultSchedule(season: string, startYear: number): SeasonSchedule {
    const seasonStartDate = new Date(Date.UTC(startYear, 6, 1)); // July 1
    const seasonEndDate = new Date(Date.UTC(startYear + 1, 5, 30, 23, 59, 59)); // June 30

    // Calibrated Premier League / European kickoff: 3rd Friday of August
    const leagueKickoffDate = new Date(Date.UTC(startYear, 7, 16, 19, 0, 0)); // August 16
    // League conclusion: Final Sunday of May
    const leagueConclusionDate = new Date(Date.UTC(startYear + 1, 4, 25, 17, 0, 0)); // May 25

    // Summer Transfer Window: July 1 to Sept 1 (23:59:59)
    const summerWindow: TransferWindow = {
      name: `Summer Transfer Window ${startYear}`,
      startDate: new Date(Date.UTC(startYear, 6, 1, 0, 0, 0)),
      endDate: new Date(Date.UTC(startYear, 8, 1, 23, 59, 59)),
      type: 'SUMMER',
    };

    // Winter Transfer Window: Jan 1 to Feb 1 (23:59:59)
    const winterWindow: TransferWindow = {
      name: `Winter Transfer Window ${startYear + 1}`,
      startDate: new Date(Date.UTC(startYear + 1, 0, 1, 0, 0, 0)),
      endDate: new Date(Date.UTC(startYear + 1, 1, 1, 23, 59, 59)),
      type: 'WINTER',
    };

    // Standard FIFA International Breaks
    const internationalBreaks: InternationalBreak[] = [
      {
        name: `FIFA Window (September ${startYear})`,
        startDate: new Date(Date.UTC(startYear, 8, 2, 0, 0, 0)),
        endDate: new Date(Date.UTC(startYear, 8, 10, 23, 59, 59)),
      },
      {
        name: `FIFA Window (October ${startYear})`,
        startDate: new Date(Date.UTC(startYear, 9, 7, 0, 0, 0)),
        endDate: new Date(Date.UTC(startYear, 9, 15, 23, 59, 59)),
      },
      {
        name: `FIFA Window (November ${startYear})`,
        startDate: new Date(Date.UTC(startYear, 10, 11, 0, 0, 0)),
        endDate: new Date(Date.UTC(startYear, 10, 19, 23, 59, 59)),
      },
      {
        name: `FIFA Window (March ${startYear + 1})`,
        startDate: new Date(Date.UTC(startYear + 1, 2, 17, 0, 0, 0)),
        endDate: new Date(Date.UTC(startYear + 1, 2, 25, 23, 59, 59)),
      },
    ];

    return {
      season,
      seasonStartDate,
      seasonEndDate,
      leagueKickoffDate,
      leagueConclusionDate,
      transferWindows: [summerWindow, winterWindow],
      internationalBreaks,
    };
  }
}
