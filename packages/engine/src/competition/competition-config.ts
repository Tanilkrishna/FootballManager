import { TieBreakerRule } from '../types/index.js';
import type { DisciplinaryRegulations } from './disciplinary-types.js';

export type CompetitionFormatType =
  | 'DOUBLE_ROUND_ROBIN'
  | 'SINGLE_ROUND_ROBIN'
  | 'KNOCKOUT'
  | 'TWO_LEGGED_KNOCKOUT'
  | 'MULTI_STAGE';

export type QualificationTarget =
  | 'CHAMPIONS_LEAGUE'
  | 'EUROPA_LEAGUE'
  | 'CONFERENCE_LEAGUE'
  | 'PROMOTION'
  | 'RELEGATION'
  | 'RELEGATION_PLAYOFF';

export interface QualificationSlot {
  target: QualificationTarget;
  positions: number[]; // 1-based positions e.g. [1, 2, 3, 4]
  notes?: string;
}

export interface KnockoutStageConfig {
  stageName: string;
  roundName: 'ROUND_OF_64' | 'ROUND_OF_32' | 'ROUND_OF_16' | 'QUARTER_FINAL' | 'SEMI_FINAL' | 'FINAL';
  legs: 1 | 2;
  awayGoalsRule: boolean;
  extraTime: boolean;
  penalties: boolean;
  neutralVenue?: boolean;
}

export interface RegulatorySourceCitation {
  documentTitle: string;
  documentEdition: string;
  publishingAuthority: string;
  sourceUrl?: string;
  publicationDate?: string;
  clauseReferences: {
    competitionFormat?: string;
    seasonDates?: string;
    tieBreakers?: string;
    relegationAndPlayoffs?: string;
    europeanQualification?: string;
    knockoutProgression?: string;
    substituteRegulations?: string;
  };
}

export interface CompetitionSeasonConfig {
  competitionId: string;
  season: string; // e.g. "2024/2025"
  name: string;
  country: string;
  tier: number;
  format: CompetitionFormatType;
  participantsCount: number;
  legsPerPairing: number; // 2 for double round robin, 1 for single
  totalMatchdays: number;
  totalFixturesExpected: number;
  pointsForWin: number;
  pointsForDraw: number;
  pointsForLoss: number;
  tieBreakers: TieBreakerRule[];
  qualificationSlots: QualificationSlot[];
  relegationSlots: number;
  relegationPlayoffSlots?: number;
  promotionSlots: number;
  seasonStartDate: string; // YYYY-MM-DD
  seasonEndDate: string; // YYYY-MM-DD
  leagueKickoffDate: string; // YYYY-MM-DD
  leagueConclusionDate: string; // YYYY-MM-DD
  maxBenchSubstitutes?: number;
  maxInMatchSubstitutions?: number;
  knockoutStages?: KnockoutStageConfig[];
  disciplinaryRegulations?: DisciplinaryRegulations;
  verificationStatus: 'VERIFIED' | 'ESTIMATED' | 'UNVERIFIED';
  sourceReference?: string;
  regulatoryCitation?: RegulatorySourceCitation;
  notes?: string;
}

export class CompetitionConfigRegistry {
  private static _configs: Map<string, CompetitionSeasonConfig> = new Map();

  static {
    // Populate default verified 2024/2025 competition configurations
    this.registerConfig({
      competitionId: 'GB1',
      season: '2024/2025',
      name: 'Premier League',
      country: 'England',
      tier: 1,
      format: 'DOUBLE_ROUND_ROBIN',
      participantsCount: 20,
      legsPerPairing: 2,
      totalMatchdays: 38,
      totalFixturesExpected: 380, // 20 * 19
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
      qualificationSlots: [
        { target: 'CHAMPIONS_LEAGUE', positions: [1, 2, 3, 4], notes: 'Top 4 qualify for UEFA Champions League Phase' },
        { target: 'EUROPA_LEAGUE', positions: [5], notes: '5th qualifies for UEFA Europa League Phase' },
        { target: 'CONFERENCE_LEAGUE', positions: [6], notes: '6th qualifies for UEFA Conference League Playoff' },
        { target: 'RELEGATION', positions: [18, 19, 20], notes: 'Bottom 3 relegated to EFL Championship' },
      ],
      relegationSlots: 3,
      promotionSlots: 0,
      seasonStartDate: '2024-07-01',
      seasonEndDate: '2025-06-30',
      leagueKickoffDate: '2024-08-16',
      leagueConclusionDate: '2025-05-25',
      maxBenchSubstitutes: 9,
      maxInMatchSubstitutions: 5,
      disciplinaryRegulations: {
        yellowCardThresholds: [
          { threshold: 5, banMatches: 1 },
          { threshold: 10, banMatches: 2 },
          { threshold: 15, banMatches: 3 },
        ],
        directRedBanMatches: 3,
        secondYellowBanMatches: 1,
        suspensionScope: 'COMPETITION_ONLY',
        domesticCountry: 'England',
      },
      verificationStatus: 'VERIFIED',
      sourceReference: 'Premier League Handbook Season 2024/25, Rules L.1 - L.39',
      regulatoryCitation: {
        documentTitle: 'The Official Premier League Handbook',
        documentEdition: 'Season 2024/25',
        publishingAuthority: 'The Football Association Premier League Limited',
        sourceUrl: 'https://www.premierleague.com/publications',
        publicationDate: '2024-07-15',
        clauseReferences: {
          competitionFormat: 'Rule L.1',
          seasonDates: 'Rule L.2',
          tieBreakers: 'Rule L.35',
          relegationAndPlayoffs: 'Rule L.38',
          europeanQualification: 'Rules L.21 - L.24',
          substituteRegulations: 'Premier League Handbook 2024/25 Rule L.21 (Max 9 substitutes named on team sheet; 5 substitutions in 3 stoppage opportunities plus half-time)',
        },
      },
    });

    this.registerConfig({
      competitionId: 'ES1',
      season: '2024/2025',
      name: 'La Liga',
      country: 'Spain',
      tier: 1,
      format: 'DOUBLE_ROUND_ROBIN',
      participantsCount: 20,
      legsPerPairing: 2,
      totalMatchdays: 38,
      totalFixturesExpected: 380, // 20 * 19
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['HEAD_TO_HEAD', 'GOAL_DIFFERENCE', 'GOALS_SCORED'],
      qualificationSlots: [
        { target: 'CHAMPIONS_LEAGUE', positions: [1, 2, 3, 4] },
        { target: 'EUROPA_LEAGUE', positions: [5] },
        { target: 'CONFERENCE_LEAGUE', positions: [6] },
        { target: 'RELEGATION', positions: [18, 19, 20] },
      ],
      relegationSlots: 3,
      promotionSlots: 0,
      seasonStartDate: '2024-07-01',
      seasonEndDate: '2025-06-30',
      leagueKickoffDate: '2024-08-15',
      leagueConclusionDate: '2025-05-25',
      maxBenchSubstitutes: 12,
      maxInMatchSubstitutions: 5,
      disciplinaryRegulations: {
        yellowCardThresholds: [
          { threshold: 5, banMatches: 1 },
          { threshold: 10, banMatches: 2 },
          { threshold: 15, banMatches: 3 },
        ],
        directRedBanMatches: 3,
        secondYellowBanMatches: 1,
        suspensionScope: 'COMPETITION_ONLY',
        domesticCountry: 'Spain',
      },
      verificationStatus: 'VERIFIED',
      sourceReference: 'RFEF General Regulations 2024/25, Article 201 (Tie-break criteria)',
      regulatoryCitation: {
        documentTitle: 'RFEF Reglamento General y Normas Reguladoras LALIGA EA SPORTS',
        documentEdition: 'Temporada 2024/2025',
        publishingAuthority: 'Real Federación Española de Fútbol & Liga Nacional de Fútbol Profesional',
        sourceUrl: 'https://rfef.es/es/normativas',
        publicationDate: '2024-07-02',
        clauseReferences: {
          competitionFormat: 'Artículo 195',
          seasonDates: 'Calendario Oficial LALIGA 2024/25',
          tieBreakers: 'Artículo 201',
          relegationAndPlayoffs: 'Artículo 197',
          europeanQualification: 'Artículo 203',
          substituteRegulations: 'RFEF Reglamento General Art. 216 & Normas Reguladoras LALIGA (Max 12 substitutes named; 5 substitutions in 3 stoppage opportunities plus half-time)',
        },
      },
    });

    this.registerConfig({
      competitionId: 'IT1',
      season: '2024/2025',
      name: 'Serie A',
      country: 'Italy',
      tier: 1,
      format: 'DOUBLE_ROUND_ROBIN',
      participantsCount: 20,
      legsPerPairing: 2,
      totalMatchdays: 38,
      totalFixturesExpected: 380, // 20 * 19
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['HEAD_TO_HEAD', 'GOAL_DIFFERENCE', 'GOALS_SCORED'],
      qualificationSlots: [
        { target: 'CHAMPIONS_LEAGUE', positions: [1, 2, 3, 4] },
        { target: 'EUROPA_LEAGUE', positions: [5] },
        { target: 'CONFERENCE_LEAGUE', positions: [6] },
        { target: 'RELEGATION', positions: [18, 19, 20] },
      ],
      relegationSlots: 3,
      promotionSlots: 0,
      seasonStartDate: '2024-07-01',
      seasonEndDate: '2025-06-30',
      leagueKickoffDate: '2024-08-17',
      leagueConclusionDate: '2025-05-25',
      maxBenchSubstitutes: 15,
      maxInMatchSubstitutions: 5,
      disciplinaryRegulations: {
        yellowCardThresholds: [
          { threshold: 5, banMatches: 1 },
          { threshold: 10, banMatches: 2 },
          { threshold: 15, banMatches: 3 },
        ],
        directRedBanMatches: 3,
        secondYellowBanMatches: 1,
        suspensionScope: 'COMPETITION_ONLY',
        domesticCountry: 'Italy',
      },
      verificationStatus: 'VERIFIED',
      sourceReference: 'Lega Serie A Official Rules 2024/25',
      regulatoryCitation: {
        documentTitle: 'Statuto-Regolamento Lega Nazionale Professionisti Serie A',
        documentEdition: 'Stagione Sportiva 2024/2025',
        publishingAuthority: 'Lega Nazionale Professionisti Serie A & FIGC',
        sourceUrl: 'https://www.legaseriea.it/en/regolamento',
        publicationDate: '2024-07-01',
        clauseReferences: {
          competitionFormat: 'Articolo 49',
          seasonDates: 'Comunicato Ufficiale N. 1 (Calendario Serie A 2024/25)',
          tieBreakers: 'Articolo 51',
          relegationAndPlayoffs: 'Articolo 50',
          europeanQualification: 'Articolo 52 & UEFA Annex A (European Performance Spot)',
          substituteRegulations: 'Lega Serie A Regolamento Campionato 2024/2025 Art. 66.1 (Max 15 substitutes named on match sheet; 5 substitutions in 3 stoppage opportunities plus half-time)',
        },
      },
    });

    this.registerConfig({
      competitionId: 'L1',
      season: '2024/2025',
      name: 'Bundesliga',
      country: 'Germany',
      tier: 1,
      format: 'DOUBLE_ROUND_ROBIN',
      participantsCount: 18,
      legsPerPairing: 2,
      totalMatchdays: 34,
      totalFixturesExpected: 306, // 18 * 17
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
      qualificationSlots: [
        { target: 'CHAMPIONS_LEAGUE', positions: [1, 2, 3, 4] },
        { target: 'EUROPA_LEAGUE', positions: [5] },
        { target: 'CONFERENCE_LEAGUE', positions: [6] },
        { target: 'RELEGATION_PLAYOFF', positions: [16], notes: 'Relegation play-off vs 3rd placed 2. Bundesliga club' },
        { target: 'RELEGATION', positions: [17, 18], notes: 'Direct relegation to 2. Bundesliga' },
      ],
      relegationSlots: 2,
      relegationPlayoffSlots: 1,
      promotionSlots: 0,
      seasonStartDate: '2024-07-01',
      seasonEndDate: '2025-06-30',
      leagueKickoffDate: '2024-08-23',
      leagueConclusionDate: '2025-05-17',
      maxBenchSubstitutes: 9,
      maxInMatchSubstitutions: 5,
      disciplinaryRegulations: {
        yellowCardThresholds: [
          { threshold: 5, banMatches: 1 },
          { threshold: 10, banMatches: 2 },
          { threshold: 15, banMatches: 3 },
        ],
        directRedBanMatches: 3,
        secondYellowBanMatches: 1,
        suspensionScope: 'COMPETITION_ONLY',
        domesticCountry: 'Germany',
      },
      verificationStatus: 'VERIFIED',
      sourceReference: 'DFL Match Regulations (SpOL) 2024/25',
      regulatoryCitation: {
        documentTitle: 'DFL Spielordnung (SpOL)',
        documentEdition: 'Ausgabe Juli 2024 (Saison 2024/2025)',
        publishingAuthority: 'DFL Deutsche Fußball Liga e.V.',
        sourceUrl: 'https://www.dfl.de/de/hintergrund/statuten/',
        publicationDate: '2024-07-01',
        clauseReferences: {
          competitionFormat: '§ 8 SpOL',
          seasonDates: 'Rahmenterminkalender 2024/25',
          tieBreakers: '§ 8 Abs. 2 SpOL',
          relegationAndPlayoffs: '§ 9 SpOL (Relegation)',
          europeanQualification: '§ 8 Abs. 4 SpOL & UEFA Annex A (European Performance Spot)',
          substituteRegulations: 'DFL Spielordnung (SpOL) § 19 Abs. 1 & 2 (Max 9 substitutes named on match sheet; 5 substitutions in 3 stoppage opportunities plus half-time)',
        },
      },
    });

    this.registerConfig({
      competitionId: 'FR1',
      season: '2024/2025',
      name: 'Ligue 1',
      country: 'France',
      tier: 1,
      format: 'DOUBLE_ROUND_ROBIN',
      participantsCount: 18,
      legsPerPairing: 2,
      totalMatchdays: 34,
      totalFixturesExpected: 306, // 18 * 17
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED', 'HEAD_TO_HEAD'],
      qualificationSlots: [
        { target: 'CHAMPIONS_LEAGUE', positions: [1, 2, 3] },
        { target: 'EUROPA_LEAGUE', positions: [4] },
        { target: 'CONFERENCE_LEAGUE', positions: [5] },
        { target: 'RELEGATION_PLAYOFF', positions: [16] },
        { target: 'RELEGATION', positions: [17, 18] },
      ],
      relegationSlots: 2,
      relegationPlayoffSlots: 1,
      promotionSlots: 0,
      seasonStartDate: '2024-07-01',
      seasonEndDate: '2025-06-30',
      leagueKickoffDate: '2024-08-16',
      leagueConclusionDate: '2025-05-18',
      maxBenchSubstitutes: 9,
      maxInMatchSubstitutions: 5,
      disciplinaryRegulations: {
        yellowCardThresholds: [
          { threshold: 5, banMatches: 1 },
          { threshold: 10, banMatches: 2 },
          { threshold: 15, banMatches: 3 },
        ],
        directRedBanMatches: 3,
        secondYellowBanMatches: 1,
        suspensionScope: 'COMPETITION_ONLY',
        domesticCountry: 'France',
      },
      verificationStatus: 'VERIFIED',
      sourceReference: 'LFP Regulations Season 2024/25',
      regulatoryCitation: {
        documentTitle: 'LFP Règlements Généraux',
        documentEdition: 'Saison 2024/2025',
        publishingAuthority: 'Ligue de Football Professionnel & FFF',
        sourceUrl: 'https://www.lfp.fr/reglements',
        publicationDate: '2024-07-01',
        clauseReferences: {
          competitionFormat: 'Article 501',
          seasonDates: 'Calendrier Général des Compétitions 2024/25',
          tieBreakers: 'Article 518',
          relegationAndPlayoffs: 'Article 504 (Barrages)',
          europeanQualification: 'Article 510',
          substituteRegulations: 'LFP Règlements de la Ligue 1 McDonald\'s 2024/2025 Art. 544 (Max 9 substitutes named; 5 substitutions in 3 stoppage opportunities plus half-time)',
        },
      },
    });

    this.registerConfig({
      competitionId: 'CL',
      season: '2024/2025',
      name: 'UEFA Champions League',
      country: 'Europe',
      tier: 1,
      format: 'MULTI_STAGE',
      participantsCount: 36,
      legsPerPairing: 2,
      totalMatchdays: 17,
      totalFixturesExpected: 189,
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
      tieBreakers: ['GOAL_DIFFERENCE', 'GOALS_SCORED'],
      qualificationSlots: [],
      relegationSlots: 0,
      promotionSlots: 0,
      seasonStartDate: '2024-07-01',
      seasonEndDate: '2025-06-30',
      leagueKickoffDate: '2024-09-17',
      leagueConclusionDate: '2025-05-31',
      maxBenchSubstitutes: 12,
      maxInMatchSubstitutions: 5,
      disciplinaryRegulations: {
        yellowCardThresholds: [
          { threshold: 3, banMatches: 1 },
          { threshold: 5, banMatches: 1 },
          { threshold: 7, banMatches: 1 },
          { threshold: 9, banMatches: 1 },
        ],
        directRedBanMatches: 1,
        secondYellowBanMatches: 1,
        suspensionScope: 'COMPETITION_ONLY',
      },
      knockoutStages: [
        { stageName: 'Knockout Phase Play-offs', roundName: 'ROUND_OF_32', legs: 2, awayGoalsRule: false, extraTime: true, penalties: true },
        { stageName: 'Round of 16', roundName: 'ROUND_OF_16', legs: 2, awayGoalsRule: false, extraTime: true, penalties: true },
        { stageName: 'Quarter-Finals', roundName: 'QUARTER_FINAL', legs: 2, awayGoalsRule: false, extraTime: true, penalties: true },
        { stageName: 'Semi-Finals', roundName: 'SEMI_FINAL', legs: 2, awayGoalsRule: false, extraTime: true, penalties: true },
        { stageName: 'Final', roundName: 'FINAL', legs: 1, awayGoalsRule: false, extraTime: true, penalties: true, neutralVenue: true },
      ],
      verificationStatus: 'VERIFIED',
      sourceReference: 'UEFA Champions League Regulations 2024/25, Articles 12-21 (New Single-League 36-team format)',
      regulatoryCitation: {
        documentTitle: 'Regulations of the UEFA Champions League',
        documentEdition: '2024/25 Season (New 36-team Single League Phase)',
        publishingAuthority: 'UEFA (Union of European Football Associations)',
        sourceUrl: 'https://documents.uefa.com/r/Regulations-of-the-UEFA-Champions-League-2024/25-Online',
        publicationDate: '2024-06-28',
        clauseReferences: {
          competitionFormat: 'Articles 12, 13, 14',
          seasonDates: 'Annex C (Match Calendar)',
          tieBreakers: 'Article 15',
          relegationAndPlayoffs: 'N/A (No drop-downs between competitions)',
          europeanQualification: 'Article 3 & Annex A',
          knockoutProgression: 'Articles 16, 17, 18',
          substituteRegulations: 'Regulations of the UEFA Champions League 2024/25 Art. 42.01 & 42.02 (Max 12 substitutes named on official match sheet; 5 substitutions in 3 stoppage opportunities plus half-time + 1 in extra time)',
        },
      },
    });
  }

  public static registerConfig(config: CompetitionSeasonConfig): void {
    const key = `${config.competitionId}_${config.season}`;
    this._configs.set(key, config);
  }

  public static getConfig(competitionId: string, season: string = '2024/2025'): CompetitionSeasonConfig | undefined {
    return this._configs.get(`${competitionId}_${season}`);
  }

  public static getAllConfigsForSeason(season: string = '2024/2025'): CompetitionSeasonConfig[] {
    return Array.from(this._configs.values()).filter(c => c.season === season);
  }

  public static hasConfig(competitionId: string, season: string = '2024/2025'): boolean {
    return this._configs.has(`${competitionId}_${season}`);
  }
}
