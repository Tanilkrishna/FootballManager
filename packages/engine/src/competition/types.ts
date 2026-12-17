import { TieBreakerRule } from '../types/index.js';

export interface LeagueRules {
  pointsForWin: number;
  pointsForDraw: number;
  pointsForLoss: number;
  tieBreakers: TieBreakerRule[];
  relegationSlots: number;
  promotionSlots: number;
  continentalSlots: {
    championsLeague: number[]; // 1-based positions e.g. [1, 2, 3, 4]
    europaLeague: number[];    // e.g. [5]
    conferenceLeague: number[]; // e.g. [6]
  };
}

export type CupRound =
  | 'ROUND_OF_64'
  | 'ROUND_OF_32'
  | 'ROUND_OF_16'
  | 'QUARTER_FINAL'
  | 'SEMI_FINAL'
  | 'FINAL';

export interface CupTie {
  id: string;
  round: CupRound;
  teamAId: string;
  teamBId: string;
  isTwoLegged: boolean;
  leg1FixtureId: string;
  leg2FixtureId?: string;
  leg1HomeScore?: number | null;
  leg1AwayScore?: number | null;
  leg2HomeScore?: number | null;
  leg2AwayScore?: number | null;
  aggregateScoreA?: number;
  aggregateScoreB?: number;
  penaltyScoreA?: number | null;
  penaltyScoreB?: number | null;
  winnerClubId?: string;
  isCompleted: boolean;
}

export interface CupRules {
  format: 'KNOCKOUT' | 'TWO_LEGGED_KNOCKOUT';
  twoLeggedRounds: CupRound[];
  extraTime: boolean;
  penalties: boolean;
  awayGoalsRule: boolean; // false in modern football
}

export interface PromotionRelegationTransition {
  season: string;
  higherCompetitionId: string;
  lowerCompetitionId: string;
  relegatedClubIds: string[];
  promotedClubIds: string[];
}
