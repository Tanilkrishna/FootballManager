import { Fixture } from '../types/index.js';
import { SeasonCalendar } from '../calendar/season-calendar.js';
import { DeterministicPRNG } from '../simulation/prng.js';

export interface PairedClubConstraint {
  clubA: string;
  clubB: string;
  reason: 'SHARED_STADIUM' | 'POLICE_SECURITY' | 'LOCAL_DERBY_ALTERNATION';
}

export interface RoundRobinGenerationOptions {
  seed?: number;
  preferredKickoffHour?: number;
  pairedClubConstraints?: PairedClubConstraint[];
}

export class RoundRobinGenerator {
  /**
   * Generates a balanced double round-robin schedule for a league.
   * Every team plays every other team once home and once away.
   * Fixtures are scheduled onto valid weekend match slots outside international breaks.
   * If an optional seed is provided, teams are deterministically shuffled using PRNG.
   */
  public static generateDoubleRoundRobin(
    competitionId: string,
    season: string,
    clubIds: string[],
    calendar: SeasonCalendar,
    options?: RoundRobinGenerationOptions
  ): Fixture[] {
    const teams = [...clubIds];

    if (options?.seed !== undefined) {
      const prng = new DeterministicPRNG(options.seed);
      for (let i = teams.length - 1; i > 0; i--) {
        const j = Math.floor(prng.next() * (i + 1));
        const temp = teams[i];
        teams[i] = teams[j];
        teams[j] = temp;
      }
    }

    const isOdd = teams.length % 2 !== 0;
    if (isOdd) {
      teams.push('BYE');
    }

    const totalTeams = teams.length;
    const singleRounds = totalTeams - 1;
    const matchesPerRound = totalTeams / 2;

    // Get available weekend slots for the season that allow domestic games
    const slots = calendar
      .getMatchSlotsForSeason(season)
      .filter(s => s.slotType === 'WEEKEND' && s.allowsDomestic);

    // Filter to one kickoff time slot per weekend to group round fixtures
    const weekendDates: Date[] = [];
    const seenWeekends = new Set<string>();

    for (const slot of slots) {
      const d = new Date(slot.date);
      const dayOfWeek = d.getUTCDay(); // 0 is Sunday, 6 is Saturday
      const satOffset = dayOfWeek === 0 ? -1 : (6 - dayOfWeek);
      const sat = new Date(d.getTime() + satOffset * 24 * 3600 * 1000);
      const weekendKey = `${sat.getUTCFullYear()}-${sat.getUTCMonth()}-${sat.getUTCDate()}`;

      if (!seenWeekends.has(weekendKey)) {
        seenWeekends.add(weekendKey);
        weekendDates.push(slot.date);
      }
    }

    const firstHalfRounds: { home: string; away: string }[][] = [];

    // Circle method for single round-robin
    const circle = [...teams];
    for (let round = 0; round < singleRounds; round++) {
      const roundMatches: { home: string; away: string }[] = [];

      for (let i = 0; i < matchesPerRound; i++) {
        const team1 = circle[i];
        const team2 = circle[totalTeams - 1 - i];

        if (team1 !== 'BYE' && team2 !== 'BYE') {
          // Alternate home and away to balance home/away runs
          if (round % 2 === 0) {
            roundMatches.push({ home: team1, away: team2 });
          } else {
            roundMatches.push({ home: team2, away: team1 });
          }
        }
      }

      firstHalfRounds.push(roundMatches);

      // Rotate circle keeping first element fixed
      const fixed = circle[0];
      const rest = circle.slice(1);
      const last = rest.pop()!;
      rest.unshift(last);
      circle.splice(0, circle.length, fixed, ...rest);
    }

    // Build second half: invert home and away
    const secondHalfRounds = firstHalfRounds.map(round =>
      round.map(m => ({ home: m.away, away: m.home }))
    );

    const allRounds = [...firstHalfRounds, ...secondHalfRounds];
    const fixtures: Fixture[] = [];
    const pairedConstraints = options?.pairedClubConstraints || [];

    // Assemble round dates: start with available weekend dates, inject non-conflicting domestic midweeks if needed
    const roundDates: Date[] = [...weekendDates];
    const totalRoundsCount = allRounds.length;

    if (roundDates.length < totalRoundsCount) {
      const mwSlots = calendar
        .getMatchSlotsForSeason(season)
        .filter(s => s.slotType === 'MIDWEEK' && s.allowsDomestic);
      const seenMw = new Set<string>();

      for (const m of mwSlots) {
        if (roundDates.length >= totalRoundsCount) break;
        const k = m.date.toISOString().slice(0, 10);
        if (!seenMw.has(k)) {
          seenMw.add(k);
          const mTime = m.date.getTime();
          const hasConflict = roundDates.some(r => Math.abs(r.getTime() - mTime) < 60 * 3600 * 1000);
          if (!hasConflict) {
            roundDates.push(m.date);
          }
        }
      }
      roundDates.sort((a, b) => a.getTime() - b.getTime());
    }

    allRounds.forEach((roundMatches, roundIdx) => {
      const roundNumber = roundIdx + 1;
      const baseDate =
        roundIdx < roundDates.length
          ? roundDates[roundIdx]
          : new Date(Date.UTC(2024, 7, 17 + roundIdx * 7, 15, 0, 0));

      // Check if both clubs in any pair are playing home in this round
      const homeClubsThisRound = new Set(roundMatches.map(m => m.home));
      const clubsToOffset = new Set<string>();

      for (const pair of pairedConstraints) {
        if (homeClubsThisRound.has(pair.clubA) && homeClubsThisRound.has(pair.clubB)) {
          // Stagger clubB to Sunday (+24 hours) to avoid stadium collision
          clubsToOffset.add(pair.clubB);
        }
      }

      roundMatches.forEach((m, matchIdx) => {
        let matchDate = new Date(baseDate);
        if (clubsToOffset.has(m.home)) {
          matchDate = new Date(matchDate.getTime() + 24 * 3600 * 1000); // Stagger by 24 hours
        }

        const seasonSlug = season.replace(/[^a-zA-Z0-9]/g, '');
        const idPrefix = season === '2024/2025' ? `fix_${competitionId}` : `fix_${competitionId}_${seasonSlug}`;
        fixtures.push({
          id: `${idPrefix}_r${roundNumber}_m${matchIdx + 1}`,
          competitionId,
          season,
          round: roundNumber,
          matchday: roundNumber,
          homeClubId: m.home,
          awayClubId: m.away,
          scheduledDate: matchDate,
          status: 'SCHEDULED',
          homeScore: null,
          awayScore: null,
          isVerified: false,
          isHistorical: false,
          isGeneratedDate: true,
          provisionalSlot: true,
          scheduleProvenance: 'PROCEDURALLY_GENERATED_SCHEDULE',
        });
      });
    });

    return fixtures;
  }
}
