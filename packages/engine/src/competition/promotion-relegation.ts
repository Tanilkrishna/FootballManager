import { SimClub } from '../types/index.js';
import { LeagueTable } from './league-table.js';
import { PromotionRelegationTransition } from './types.js';

export class PromotionRelegationManager {
  /**
   * Executes promotion and relegation between two linked leagues at the end of a season.
   */
  public static executeTransition(
    season: string,
    higherLeagueTable: LeagueTable,
    lowerLeagueTable: LeagueTable,
    allClubs: SimClub[]
  ): PromotionRelegationTransition {
    const higherStandings = higherLeagueTable.getStandings();
    const lowerStandings = lowerLeagueTable.getStandings();

    const rules = higherLeagueTable.getRules();
    const numToRelegate = rules.relegationSlots;
    const numToPromote = lowerLeagueTable.getRules().promotionSlots;

    const slots = Math.min(numToRelegate, numToPromote);

    // Relegated: bottom 'slots' from higher league
    const relegatedEntries = higherStandings.slice(higherStandings.length - slots);
    const relegatedClubIds = relegatedEntries.map(e => e.clubId);

    // Promoted: top 'slots' from lower league
    const promotedEntries = lowerStandings.slice(0, slots);
    const promotedClubIds = promotedEntries.map(e => e.clubId);

    // Update club competition references
    for (const club of allClubs) {
      if (relegatedClubIds.includes(club.id)) {
        club.competitionId = lowerLeagueTable.getCompetitionId();
      } else if (promotedClubIds.includes(club.id)) {
        club.competitionId = higherLeagueTable.getCompetitionId();
      }
    }

    return {
      season,
      higherCompetitionId: higherLeagueTable.getCompetitionId(),
      lowerCompetitionId: lowerLeagueTable.getCompetitionId(),
      relegatedClubIds,
      promotedClubIds,
    };
  }
}
