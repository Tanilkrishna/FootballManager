import { QualificationTarget } from './competition-config.js';

export interface LeagueStandingRecord {
  clubId: string;
  position: number;
  points: number;
  goalDifference: number;
  goalsFor: number;
}

export interface EuropeanQualificationEntry {
  clubId: string;
  competition: QualificationTarget;
  entryStage: string;
  qualificationMethod:
    | 'LEAGUE_POSITION'
    | 'DOMESTIC_CUP_WINNER'
    | 'LEAGUE_CUP_WINNER'
    | 'CASCADE_LEAGUE_POSITION'
    | 'EUROPEAN_PERFORMANCE_SPOT'
    | 'TITLEHOLDER_AUTOMATIC';
  originalCriteria: string;
}

export interface RelegationEntry {
  clubId: string;
  position: number;
  target: 'RELEGATION' | 'RELEGATION_PLAYOFF';
  notes: string;
}

export interface AssociationCoefficientRecord {
  associationCode: string; // 'IT', 'DE', 'GB', 'FR', 'ES'
  countryName: string;
  season: string; // e.g. '2023/24'
  points: number; // e.g. 21.000
  rank: number;
}

export interface TitleholderRebalancingResult {
  clTitleholderDomesticQualified: boolean;
  clRebalancedClubId?: string;
  clRebalancedStage?: string;
  elTitleholderDomesticQualified: boolean;
  elRebalancedClubId?: string;
  elRebalancedStage?: string;
  notes: string[];
}

export const OFFICIAL_2023_2024_UEFA_COEFFICIENTS: AssociationCoefficientRecord[] = [
  { associationCode: 'IT', countryName: 'Italy', season: '2023/24', points: 21.000, rank: 1 },
  { associationCode: 'DE', countryName: 'Germany', season: '2023/24', points: 19.357, rank: 2 },
  { associationCode: 'GB', countryName: 'England', season: '2023/24', points: 17.375, rank: 3 },
  { associationCode: 'FR', countryName: 'France', season: '2023/24', points: 16.250, rank: 4 },
  { associationCode: 'ES', countryName: 'Spain', season: '2023/24', points: 16.062, rank: 5 },
];

export interface SeasonQualificationResolution {
  competitionId: string;
  season: string;
  championsLeague: EuropeanQualificationEntry[];
  europaLeague: EuropeanQualificationEntry[];
  conferenceLeague: EuropeanQualificationEntry[];
  relegation: RelegationEntry[];
  titleholderRebalancing?: TitleholderRebalancingResult;
}

export interface DynamicQualificationContext {
  competitionId: string;
  season: string;
  standings: LeagueStandingRecord[];
  primaryDomesticCupWinnerClubId?: string; // FA Cup, Copa del Rey, DFB-Pokal, Coppa Italia, Coupe de France
  secondaryDomesticCupWinnerClubId?: string; // EFL Carabao Cup in England
  hasEuropeanPerformanceSpot?: boolean; // UEFA EPS: Top 2 associations get extra 5th CL slot (e.g. Italy & Germany in 24/25)
  coefficientRankings?: AssociationCoefficientRecord[];
  clTitleholderClubId?: string;
  elTitleholderClubId?: string;
  championsPathHighestCoefficientClubId?: string; // For CL titleholder rebalancing
  leaguePathHighestCoefficientClubId?: string; // For EL titleholder rebalancing
}

/**
 * EuropeanQualificationResolver resolves exact European qualification and domestic relegation
 * respecting real-world UEFA regulations, domestic cup-winner cascades, and European Performance Spots.
 *
 * References:
 * - UEFA Champions League Regulations 2024/25, Article 3 & Annex A
 * - Premier League Handbook 2024/25, Rules L.21 - L.24
 * - RFEF Reglamento General 2024/25, Art. 203
 * - Lega Serie A Statuto-Regolamento 2024/25, Art. 52
 * - DFL Spielordnung (SpOL) 2024/25, § 8 Abs. 4
 * - LFP Règlements Généraux 2024/25, Art. 510
 */
export class EuropeanQualificationResolver {
  public static getAssociationCodeForCompetition(competitionId: string): string | undefined {
    switch (competitionId) {
      case 'GB1':
        return 'GB';
      case 'ES1':
        return 'ES';
      case 'IT1':
        return 'IT';
      case 'L1':
        return 'DE';
      case 'FR1':
        return 'FR';
      default:
        return undefined;
    }
  }

  public static resolveEuropeanPerformanceSpots(rankings: AssociationCoefficientRecord[]): string[] {
    const sorted = [...rankings].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      return a.rank - b.rank;
    });
    return sorted.slice(0, 2).map(r => r.associationCode);
  }

  public static resolveTitleholderRebalancing(context: DynamicQualificationContext): TitleholderRebalancingResult {
    const {
      standings,
      clTitleholderClubId,
      elTitleholderClubId,
      hasEuropeanPerformanceSpot,
      coefficientRankings,
      competitionId,
      championsPathHighestCoefficientClubId,
      leaguePathHighestCoefficientClubId,
    } = context;

    let effectiveHasEps = hasEuropeanPerformanceSpot;
    if (effectiveHasEps === undefined && coefficientRankings && coefficientRankings.length > 0) {
      const topAssocs = EuropeanQualificationResolver.resolveEuropeanPerformanceSpots(coefficientRankings);
      const assocCode = EuropeanQualificationResolver.getAssociationCodeForCompetition(competitionId);
      effectiveHasEps = assocCode ? topAssocs.includes(assocCode) : false;
    }

    const clSpotsCount = effectiveHasEps ? 5 : competitionId === 'FR1' ? 3 : 4;
    const sorted = [...standings].sort((a, b) => a.position - b.position);
    const topClClubIds = new Set(sorted.slice(0, clSpotsCount).map(c => c.clubId));

    const notes: string[] = [];
    let clTitleholderDomesticQualified = false;
    let clRebalancedClubId: string | undefined;
    let clRebalancedStage: string | undefined;

    if (clTitleholderClubId) {
      if (topClClubIds.has(clTitleholderClubId)) {
        clTitleholderDomesticQualified = true;
        clRebalancedClubId = championsPathHighestCoefficientClubId || 'club_champions_path_top_seed';
        clRebalancedStage = 'LEAGUE_PHASE';
        notes.push(
          `UCL titleholder (${clTitleholderClubId}) qualified via domestic position. Direct League Phase spot rebalanced to highest-coefficient domestic champion (${clRebalancedClubId}) in Champions Path qualifying (UEFA Annex A.3.1).`
        );
      } else {
        notes.push(
          `UCL titleholder (${clTitleholderClubId}) did not qualify via domestic league; retains direct automatic entry to League Phase (UEFA Art. 3.01).`
        );
      }
    }

    let elTitleholderDomesticQualified = false;
    let elRebalancedClubId: string | undefined;
    let elRebalancedStage: string | undefined;

    if (elTitleholderClubId) {
      if (topClClubIds.has(elTitleholderClubId)) {
        elTitleholderDomesticQualified = true;
        elRebalancedClubId = leaguePathHighestCoefficientClubId || 'club_league_path_top_seed';
        elRebalancedStage = 'LEAGUE_PHASE';
        notes.push(
          `UEL titleholder (${elTitleholderClubId}) qualified for UCL via domestic league. Direct League Phase spot rebalanced to highest-coefficient club in UCL qualifying (${elRebalancedClubId}) (UEFA Annex A.3.2).`
        );
      } else {
        notes.push(
          `UEL titleholder (${elTitleholderClubId}) did not qualify for UCL via domestic league; enters UCL League Phase directly as EL titleholder (UEFA Art. 3.03).`
        );
      }
    }

    return {
      clTitleholderDomesticQualified,
      clRebalancedClubId,
      clRebalancedStage,
      elTitleholderDomesticQualified,
      elRebalancedClubId,
      elRebalancedStage,
      notes,
    };
  }

  public static resolve(context: DynamicQualificationContext): SeasonQualificationResolution {
    const {
      competitionId,
      season,
      standings,
      primaryDomesticCupWinnerClubId,
      secondaryDomesticCupWinnerClubId,
      hasEuropeanPerformanceSpot,
      coefficientRankings,
    } = context;

    let effectiveHasEps = hasEuropeanPerformanceSpot;
    if (effectiveHasEps === undefined && coefficientRankings && coefficientRankings.length > 0) {
      const topAssocs = EuropeanQualificationResolver.resolveEuropeanPerformanceSpots(coefficientRankings);
      const assocCode = EuropeanQualificationResolver.getAssociationCodeForCompetition(competitionId);
      effectiveHasEps = assocCode ? topAssocs.includes(assocCode) : false;
    }

    const sorted = [...standings].sort((a, b) => a.position - b.position);
    const qualifiedClubs = new Set<string>();

    const championsLeague: EuropeanQualificationEntry[] = [];
    const europaLeague: EuropeanQualificationEntry[] = [];
    const conferenceLeague: EuropeanQualificationEntry[] = [];
    const relegation: RelegationEntry[] = [];

    // Titleholder automatic spots if club belongs to this league but missed domestic CL qualification
    const applyTitleholders = () => {
      if (context.clTitleholderClubId && !qualifiedClubs.has(context.clTitleholderClubId)) {
        const isClubInStandings = sorted.some(c => c.clubId === context.clTitleholderClubId);
        if (isClubInStandings) {
          championsLeague.push({
            clubId: context.clTitleholderClubId,
            competition: 'CHAMPIONS_LEAGUE',
            entryStage: 'LEAGUE_PHASE',
            qualificationMethod: 'TITLEHOLDER_AUTOMATIC',
            originalCriteria: 'UEFA Champions League Titleholder Guaranteed Spot (UEFA Art. 3.01)',
          });
          qualifiedClubs.add(context.clTitleholderClubId);
        }
      }

      if (context.elTitleholderClubId && !qualifiedClubs.has(context.elTitleholderClubId)) {
        const isClubInStandings = sorted.some(c => c.clubId === context.elTitleholderClubId);
        if (isClubInStandings) {
          championsLeague.push({
            clubId: context.elTitleholderClubId,
            competition: 'CHAMPIONS_LEAGUE',
            entryStage: 'LEAGUE_PHASE',
            qualificationMethod: 'TITLEHOLDER_AUTOMATIC',
            originalCriteria: 'UEFA Europa League Titleholder Guaranteed Spot (UEFA Art. 3.03)',
          });
          qualifiedClubs.add(context.elTitleholderClubId);
        }
      }
    };

    if (competitionId === 'GB1') {
      // -------------------------------------------------------------
      // ENGLAND (Premier League)
      // Base: Top 4 CL. 5th + FA Cup -> EL. EFL Cup -> ECL.
      // With EPS: Top 5 CL.
      // -------------------------------------------------------------
      const clSpotsCount = effectiveHasEps ? 5 : 4;

      for (let i = 0; i < clSpotsCount && i < sorted.length; i++) {
        const club = sorted[i];
        championsLeague.push({
          clubId: club.clubId,
          competition: 'CHAMPIONS_LEAGUE',
          entryStage: 'LEAGUE_PHASE',
          qualificationMethod:
            i === 4 && effectiveHasEps ? 'EUROPEAN_PERFORMANCE_SPOT' : 'LEAGUE_POSITION',
          originalCriteria:
            i === 4 && effectiveHasEps
              ? 'UEFA European Performance Spot (5th place)'
              : `Premier League Position #${club.position}`,
        });
        qualifiedClubs.add(club.clubId);
      }

      applyTitleholders();

      // FA Cup winner resolution for Europa League
      let faCupSlotTaken = false;
      if (primaryDomesticCupWinnerClubId) {
        if (!qualifiedClubs.has(primaryDomesticCupWinnerClubId)) {
          europaLeague.push({
            clubId: primaryDomesticCupWinnerClubId,
            competition: 'EUROPA_LEAGUE',
            entryStage: 'LEAGUE_PHASE',
            qualificationMethod: 'DOMESTIC_CUP_WINNER',
            originalCriteria: 'FA Cup Winner',
          });
          qualifiedClubs.add(primaryDomesticCupWinnerClubId);
          faCupSlotTaken = true;
        }
      }

      // 5th place (or next non-CL place) to Europa League
      const highestNonQualifiedForEl = sorted.find(c => !qualifiedClubs.has(c.clubId));
      if (highestNonQualifiedForEl) {
        europaLeague.push({
          clubId: highestNonQualifiedForEl.clubId,
          competition: 'EUROPA_LEAGUE',
          entryStage: 'LEAGUE_PHASE',
          qualificationMethod: 'LEAGUE_POSITION',
          originalCriteria: `Premier League Position #${highestNonQualifiedForEl.position}`,
        });
        qualifiedClubs.add(highestNonQualifiedForEl.clubId);
      }

      // If FA Cup winner already qualified for CL/EL, slot cascades to next league position
      if (!faCupSlotTaken) {
        const cascadeEl = sorted.find(c => !qualifiedClubs.has(c.clubId));
        if (cascadeEl) {
          europaLeague.push({
            clubId: cascadeEl.clubId,
            competition: 'EUROPA_LEAGUE',
            entryStage: 'LEAGUE_PHASE',
            qualificationMethod: 'CASCADE_LEAGUE_POSITION',
            originalCriteria: `FA Cup cascade to Premier League Position #${cascadeEl.position}`,
          });
          qualifiedClubs.add(cascadeEl.clubId);
        }
      }

      // EFL Cup (Carabao Cup) resolution for Conference League
      let eflSlotTaken = false;
      if (secondaryDomesticCupWinnerClubId) {
        if (!qualifiedClubs.has(secondaryDomesticCupWinnerClubId)) {
          conferenceLeague.push({
            clubId: secondaryDomesticCupWinnerClubId,
            competition: 'CONFERENCE_LEAGUE',
            entryStage: 'PLAYOFF_ROUND',
            qualificationMethod: 'LEAGUE_CUP_WINNER',
            originalCriteria: 'EFL Cup Winner',
          });
          qualifiedClubs.add(secondaryDomesticCupWinnerClubId);
          eflSlotTaken = true;
        }
      }

      // If EFL Cup winner already qualified, slot cascades to next league position
      if (!eflSlotTaken) {
        const cascadeEcl = sorted.find(c => !qualifiedClubs.has(c.clubId));
        if (cascadeEcl) {
          conferenceLeague.push({
            clubId: cascadeEcl.clubId,
            competition: 'CONFERENCE_LEAGUE',
            entryStage: 'PLAYOFF_ROUND',
            qualificationMethod: 'CASCADE_LEAGUE_POSITION',
            originalCriteria: `EFL Cup cascade to Premier League Position #${cascadeEcl.position}`,
          });
          qualifiedClubs.add(cascadeEcl.clubId);
        }
      }

      // Relegation: Bottom 3
      const relegated = sorted.slice(-3);
      for (const r of relegated) {
        relegation.push({
          clubId: r.clubId,
          position: r.position,
          target: 'RELEGATION',
          notes: 'Direct relegation to EFL Championship (Premier League Rule L.38)',
        });
      }
    } else if (competitionId === 'ES1' || competitionId === 'IT1' || competitionId === 'L1') {
      // -------------------------------------------------------------
      // SPAIN, ITALY, GERMANY
      // Top 4 CL (or Top 5 if European Performance Spot)
      // -------------------------------------------------------------
      const clSpotsCount = effectiveHasEps ? 5 : 4;

      for (let i = 0; i < clSpotsCount && i < sorted.length; i++) {
        const club = sorted[i];
        championsLeague.push({
          clubId: club.clubId,
          competition: 'CHAMPIONS_LEAGUE',
          entryStage: 'LEAGUE_PHASE',
          qualificationMethod:
            i === 4 && effectiveHasEps ? 'EUROPEAN_PERFORMANCE_SPOT' : 'LEAGUE_POSITION',
          originalCriteria:
            i === 4 && effectiveHasEps
              ? 'UEFA European Performance Spot (5th place)'
              : `League Position #${club.position}`,
        });
        qualifiedClubs.add(club.clubId);
      }

      applyTitleholders();

      // Domestic Cup winner to Europa League
      let cupSlotTaken = false;
      if (primaryDomesticCupWinnerClubId) {
        if (!qualifiedClubs.has(primaryDomesticCupWinnerClubId)) {
          europaLeague.push({
            clubId: primaryDomesticCupWinnerClubId,
            competition: 'EUROPA_LEAGUE',
            entryStage: 'LEAGUE_PHASE',
            qualificationMethod: 'DOMESTIC_CUP_WINNER',
            originalCriteria: 'Domestic Cup Winner',
          });
          qualifiedClubs.add(primaryDomesticCupWinnerClubId);
          cupSlotTaken = true;
        }
      }

      // Next highest league position to Europa League
      const nextEl = sorted.find(c => !qualifiedClubs.has(c.clubId));
      if (nextEl) {
        europaLeague.push({
          clubId: nextEl.clubId,
          competition: 'EUROPA_LEAGUE',
          entryStage: 'LEAGUE_PHASE',
          qualificationMethod: 'LEAGUE_POSITION',
          originalCriteria: `League Position #${nextEl.position}`,
        });
        qualifiedClubs.add(nextEl.clubId);
      }

      // If cup winner was already qualified, cascade extra EL spot to league
      if (!cupSlotTaken) {
        const cascadeEl = sorted.find(c => !qualifiedClubs.has(c.clubId));
        if (cascadeEl) {
          europaLeague.push({
            clubId: cascadeEl.clubId,
            competition: 'EUROPA_LEAGUE',
            entryStage: 'LEAGUE_PHASE',
            qualificationMethod: 'CASCADE_LEAGUE_POSITION',
            originalCriteria: `Cup cascade to League Position #${cascadeEl.position}`,
          });
          qualifiedClubs.add(cascadeEl.clubId);
        }
      }

      // Next position to Conference League
      const eclSlot = sorted.find(c => !qualifiedClubs.has(c.clubId));
      if (eclSlot) {
        conferenceLeague.push({
          clubId: eclSlot.clubId,
          competition: 'CONFERENCE_LEAGUE',
          entryStage: 'PLAYOFF_ROUND',
          qualificationMethod: cupSlotTaken ? 'LEAGUE_POSITION' : 'CASCADE_LEAGUE_POSITION',
          originalCriteria: `League Position #${eclSlot.position}`,
        });
        qualifiedClubs.add(eclSlot.clubId);
      }

      // Relegation
      if (competitionId === 'L1') {
        // Bundesliga: 16th playoff, 17th & 18th direct
        const pos16 = sorted[15];
        if (pos16) {
          relegation.push({
            clubId: pos16.clubId,
            position: 16,
            target: 'RELEGATION_PLAYOFF',
            notes: 'Relegation play-off vs 3rd placed 2. Bundesliga club (DFL SpOL § 9)',
          });
        }
        const pos17 = sorted[16];
        if (pos17) {
          relegation.push({
            clubId: pos17.clubId,
            position: 17,
            target: 'RELEGATION',
            notes: 'Direct relegation to 2. Bundesliga (DFL SpOL § 9)',
          });
        }
        const pos18 = sorted[17];
        if (pos18) {
          relegation.push({
            clubId: pos18.clubId,
            position: 18,
            target: 'RELEGATION',
            notes: 'Direct relegation to 2. Bundesliga (DFL SpOL § 9)',
          });
        }
      } else {
        // La Liga & Serie A: Bottom 3 direct
        const bottom3 = sorted.slice(-3);
        for (const r of bottom3) {
          relegation.push({
            clubId: r.clubId,
            position: r.position,
            target: 'RELEGATION',
            notes: 'Direct relegation to second tier',
          });
        }
      }
    } else if (competitionId === 'FR1') {
      // -------------------------------------------------------------
      // FRANCE (Ligue 1 - 5th association)
      // Top 3 CL League Phase, 4th CL Q3.
      // 5th + Coupe de France -> EL. 6th -> ECL.
      // 16th Playoff, 17th & 18th Relegated.
      // -------------------------------------------------------------
      for (let i = 0; i < 3 && i < sorted.length; i++) {
        championsLeague.push({
          clubId: sorted[i].clubId,
          competition: 'CHAMPIONS_LEAGUE',
          entryStage: 'LEAGUE_PHASE',
          qualificationMethod: 'LEAGUE_POSITION',
          originalCriteria: `Ligue 1 Position #${sorted[i].position}`,
        });
        qualifiedClubs.add(sorted[i].clubId);
      }
      if (sorted[3]) {
        championsLeague.push({
          clubId: sorted[3].clubId,
          competition: 'CHAMPIONS_LEAGUE',
          entryStage: 'THIRD_QUALIFYING_ROUND',
          qualificationMethod: 'LEAGUE_POSITION',
          originalCriteria: `Ligue 1 Position #${sorted[3].position}`,
        });
        qualifiedClubs.add(sorted[3].clubId);
      }

      applyTitleholders();

      let cupSlotTaken = false;
      if (primaryDomesticCupWinnerClubId) {
        if (!qualifiedClubs.has(primaryDomesticCupWinnerClubId)) {
          europaLeague.push({
            clubId: primaryDomesticCupWinnerClubId,
            competition: 'EUROPA_LEAGUE',
            entryStage: 'LEAGUE_PHASE',
            qualificationMethod: 'DOMESTIC_CUP_WINNER',
            originalCriteria: 'Coupe de France Winner',
          });
          qualifiedClubs.add(primaryDomesticCupWinnerClubId);
          cupSlotTaken = true;
        }
      }

      const nextEl = sorted.find(c => !qualifiedClubs.has(c.clubId));
      if (nextEl) {
        europaLeague.push({
          clubId: nextEl.clubId,
          competition: 'EUROPA_LEAGUE',
          entryStage: 'LEAGUE_PHASE',
          qualificationMethod: 'LEAGUE_POSITION',
          originalCriteria: `Ligue 1 Position #${nextEl.position}`,
        });
        qualifiedClubs.add(nextEl.clubId);
      }

      if (!cupSlotTaken) {
        const cascadeEl = sorted.find(c => !qualifiedClubs.has(c.clubId));
        if (cascadeEl) {
          europaLeague.push({
            clubId: cascadeEl.clubId,
            competition: 'EUROPA_LEAGUE',
            entryStage: 'LEAGUE_PHASE',
            qualificationMethod: 'CASCADE_LEAGUE_POSITION',
            originalCriteria: `Coupe de France cascade to Position #${cascadeEl.position}`,
          });
          qualifiedClubs.add(cascadeEl.clubId);
        }
      }

      const eclSlot = sorted.find(c => !qualifiedClubs.has(c.clubId));
      if (eclSlot) {
        conferenceLeague.push({
          clubId: eclSlot.clubId,
          competition: 'CONFERENCE_LEAGUE',
          entryStage: 'PLAYOFF_ROUND',
          qualificationMethod: cupSlotTaken ? 'LEAGUE_POSITION' : 'CASCADE_LEAGUE_POSITION',
          originalCriteria: `Ligue 1 Position #${eclSlot.position}`,
        });
        qualifiedClubs.add(eclSlot.clubId);
      }

      if (sorted[15]) {
        relegation.push({
          clubId: sorted[15].clubId,
          position: 16,
          target: 'RELEGATION_PLAYOFF',
          notes: 'Barrages de relégation vs Ligue 2 playoff winner (LFP Art. 504)',
        });
      }
      if (sorted[16]) {
        relegation.push({
          clubId: sorted[16].clubId,
          position: 17,
          target: 'RELEGATION',
          notes: 'Direct relegation to Ligue 2 (LFP Art. 504)',
        });
      }
      if (sorted[17]) {
        relegation.push({
          clubId: sorted[17].clubId,
          position: 18,
          target: 'RELEGATION',
          notes: 'Direct relegation to Ligue 2 (LFP Art. 504)',
        });
      }
    }

    const titleholderRebalancing = EuropeanQualificationResolver.resolveTitleholderRebalancing(context);

    return {
      competitionId,
      season,
      championsLeague,
      europaLeague,
      conferenceLeague,
      relegation,
      titleholderRebalancing,
    };
  }
}
