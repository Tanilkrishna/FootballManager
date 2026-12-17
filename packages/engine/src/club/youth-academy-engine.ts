import { PlayerAttributes, Position, SimClub, SimPlayer } from '../types/index.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import { calculateOvr } from '../rating/ovr-calculator.js';
import { PlayerProgressionEngine } from '../progression/progression-engine.js';
import {
  AcademyPlayer,
  ClubAcademyState,
  ClubInfrastructureState,
  StaffEffectSummary,
} from './club-org-types.js';

const YOUTH_FIRST_NAMES = [
  'Leo', 'Noah', 'Oliver', 'Hugo', 'Lucas', 'Mateo', 'Ethan', 'Liam',
  'Jude', 'Gabriel', 'Theo', 'Samuel', 'Daniel', 'Kai', 'enzo', 'Nico',
];
const YOUTH_LAST_NAMES = [
  'Taylor', 'Garcia', 'Muller', 'Bernard', 'Kowalski', 'Santos', 'Bakker', 'Hansen',
  'Esposito', 'Murphy', 'Kone', 'Novak', 'Jansen', 'Costa', 'Wright', 'Reyes',
];
const YOUTH_POSITIONS: Position[] = ['GK', 'GK', 'CB', 'CB', 'LB', 'RB', 'DM', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST'];

export class YouthAcademyEngine {
  public static createEmptyAcademyState(clubId: string): ClubAcademyState {
    return {
      clubId,
      players: [],
      intakeSeasons: [],
    };
  }

  /**
   * Generates a deterministic annual youth intake once per season per club.
   * Potential ratings follow a realistic distribution (no uniform 90+ inflation).
   */
  public static runAnnualYouthIntake(params: {
    academy: ClubAcademyState;
    club: SimClub;
    season: string;
    dateStr: string;
    infra: ClubInfrastructureState;
    staffEffects: StaffEffectSummary;
    seed: number;
    count?: number;
    country?: string;
  }): AcademyPlayer[] {
    const { academy, club, season, dateStr, infra, staffEffects, seed, count = 4, country } = params;
    const COMP_COUNTRY_FALLBACK: Record<string, string> = {
      GB1: 'England',
      ES1: 'Spain',
      IT1: 'Italy',
      L1: 'Germany',
      FR1: 'France',
    };
    const clubCountry = country || (club as any).country || COMP_COUNTRY_FALLBACK[club.competitionId] || 'England';

    if (academy.intakeSeasons.includes(season)) {
      return [];
    }
    academy.intakeSeasons.push(season);

    const prng = new DeterministicPRNG(seed + season.charCodeAt(0) * 19);
    const qualityScore =
      infra.youthFacilities * 0.45 +
      infra.youthRecruitment * 0.35 +
      (club.reputation || 60) * 0.2;
    const coachBonus = staffEffects.youthIntakeQualityBonusPct / 100;

    const generated: AcademyPlayer[] = [];
    const intakeYear = parseInt(dateStr.slice(0, 4), 10) || 2024;

    for (let i = 0; i < count; i++) {
      const pos = YOUTH_POSITIONS[prng.nextInt(0, YOUTH_POSITIONS.length - 1)];
      const age = prng.nextInt(15, 17);
      const birthYear = intakeYear - age;
      const birthMonth = String(prng.nextInt(1, 12)).padStart(2, '0');
      const birthDay = String(prng.nextInt(1, 28)).padStart(2, '0');
      const dob = `${birthYear}-${birthMonth}-${birthDay}`;

      const firstRaw = YOUTH_FIRST_NAMES[prng.nextInt(0, YOUTH_FIRST_NAMES.length - 1)];
      const first = firstRaw.charAt(0).toUpperCase() + firstRaw.slice(1);
      const last = YOUTH_LAST_NAMES[prng.nextInt(0, YOUTH_LAST_NAMES.length - 1)];

      const baseOvr = Math.max(
        38,
        Math.min(62, Math.round(36 + qualityScore * 0.22 + prng.nextInt(-4, 6)))
      );

      // Realistic potential distribution: most 60-76, occasional 78-86, rare 87-91
      const roll = prng.next();
      let potCeiling = 62 + Math.round(qualityScore * 0.14 * (1 + coachBonus)) + prng.nextInt(-5, 6);
      if (roll > 0.92) {
        potCeiling += 10;
      } else if (roll > 0.72) {
        potCeiling += 5;
      }
      const potentialRating = Math.max(baseOvr + 6, Math.min(92, potCeiling));

      const attrBase = baseOvr;
      const jitter = () => Math.max(20, Math.min(85, attrBase + prng.nextInt(-8, 8)));

      const attributes: PlayerAttributes = {
        ballControl: jitter(),
        crossing: jitter(),
        curve: jitter(),
        dribbling: jitter(),
        finishing: jitter(),
        freeKickAccuracy: jitter(),
        headingAccuracy: jitter(),
        longPassing: jitter(),
        longShots: jitter(),
        marking: jitter(),
        penalties: jitter(),
        shortPassing: jitter(),
        shotPower: jitter(),
        slidingTackle: jitter(),
        standingTackle: jitter(),
        volleys: jitter(),
        aggression: jitter(),
        anticipation: jitter(),
        composure: jitter(),
        concentration: jitter(),
        decisions: jitter(),
        determination: Math.max(40, Math.min(90, attrBase + prng.nextInt(0, 15))),
        flair: jitter(),
        leadership: jitter(),
        offTheBall: jitter(),
        positioning: jitter(),
        teamwork: jitter(),
        vision: jitter(),
        workRateAttacking: jitter(),
        workRateDefending: jitter(),
        acceleration: Math.min(85, jitter() + 5),
        agility: Math.min(85, jitter() + 5),
        balance: jitter(),
        jumpingReach: jitter(),
        naturalFitness: Math.max(45, Math.min(90, jitter() + 4)),
        pace: Math.min(85, jitter() + 5),
        stamina: jitter(),
        strength: Math.max(25, jitter() - 6),
        gkDiving: pos === 'GK' ? attrBase + 4 : 12,
        gkHandling: pos === 'GK' ? attrBase + 4 : 12,
        gkKicking: pos === 'GK' ? attrBase + 2 : 12,
        gkPositioning: pos === 'GK' ? attrBase + 3 : 12,
        gkReflexes: pos === 'GK' ? attrBase + 5 : 12,
        gkOneOnOnes: pos === 'GK' ? attrBase + 3 : 12,
        injuryProneness: prng.nextInt(15, 45),
        consistency: prng.nextInt(45, 75),
        bigMatchTemperament: prng.nextInt(45, 75),
        controversy: prng.nextInt(10, 40),
        ambition: prng.nextInt(50, 85),
        loyalty: prng.nextInt(45, 85),
      };

      const calcOvr = Math.min(potentialRating - 2, calculateOvr(attributes, pos));
      const playerId = `youth_${club.id}_${season.replace(/[^0-9]/g, '')}_${academy.players.length + i + 1}`;

      const youthEnd = new Date(`${dateStr}T00:00:00Z`);
      youthEnd.setUTCFullYear(youthEnd.getUTCFullYear() + 2);

      const yp: AcademyPlayer = {
        id: playerId,
        clubId: club.id,
        name: `${first} ${last}`,
        dateOfBirth: dob,
        nationality: clubCountry,
        primaryPosition: pos,
        overallRating: calcOvr,
        potentialRating,
        attributes,
        intakeSeason: season,
        joinedDate: dateStr,
        weeklyWageEur: 450 + Math.round((calcOvr - 40) * 25),
        contractEndDate: youthEnd.toISOString().slice(0, 10),
        focus: 'BALANCED',
        progressionXp: 0,
        trainingHistory: [
          {
            clubId: club.id,
            season,
            startDate: dateStr,
            endDate: dateStr,
            weeksTrained: 0,
          },
        ],
        developmentHistory: [
          { date: dateStr, ovr: calcOvr, note: `Joined youth academy (${season} intake)` },
        ],
        injuryHistory: [],
        status: 'ACTIVE',
        isSynthetic: true,
        provenance: 'SIMULATION_GENERATED_YOUTH',
      };

      academy.players.push(yp);
      generated.push(yp);
    }

    return generated;
  }

  /**
   * Advances weekly academy training history and development, and handles age-out transitions (19+).
   */
  public static processWeeklyAcademyTick(params: {
    academy: ClubAcademyState;
    season: string;
    dateStr: string;
    infra: ClubInfrastructureState;
    staffEffects: StaffEffectSummary;
    seed: number;
  }): { agedOutIds: string[] } {
    const { academy, season, dateStr, infra, staffEffects, seed } = params;
    const agedOutIds: string[] = [];

    const facilityMult = 0.75 + (infra.youthFacilities / 100) * 0.5;
    const coachMult = 1 + staffEffects.youthIntakeQualityBonusPct / 100;

    for (let i = 0; i < academy.players.length; i++) {
      const yp = academy.players[i];
      if (yp.status !== 'ACTIVE') continue;

      // Check age-out (19+ years old)
      const age = this.calculateAge(yp.dateOfBirth, dateStr);
      if (age >= 19) {
        yp.status = 'AGED_OUT';
        yp.developmentHistory.push({
          date: dateStr,
          ovr: yp.overallRating,
          note: 'Aged out of youth academy eligibility (19+)',
        });
        agedOutIds.push(yp.id);
        continue;
      }

      // Accumulate qualifying training history
      let seasonHist = yp.trainingHistory.find(
        (h) => h.clubId === yp.clubId && h.season === season
      );
      if (!seasonHist) {
        seasonHist = {
          clubId: yp.clubId,
          season,
          startDate: dateStr,
          endDate: dateStr,
          weeksTrained: 0,
        };
        yp.trainingHistory.push(seasonHist);
      }
      seasonHist.weeksTrained += 1;
      seasonHist.endDate = dateStr;

      // Apply bounded youth development through PlayerProgressionEngine
      const tempSimPlayer: SimPlayer = {
        id: yp.id,
        name: yp.name,
        primaryPosition: yp.primaryPosition,
        overallRating: yp.overallRating,
        potentialRating: yp.potentialRating,
        condition: 100,
        attributes: yp.attributes,
        clubId: yp.clubId,
        dateOfBirth: yp.dateOfBirth,
        nationality: yp.nationality,
        progressionXp: yp.progressionXp,
      };
      const res = PlayerProgressionEngine.applyTrainingXp(
        tempSimPlayer,
        14 * facilityMult * coachMult,
        dateStr,
        seed + i * 17
      );
      yp.progressionXp = tempSimPlayer.progressionXp ?? yp.progressionXp;
      if (res.ovrDelta > 0) {
        yp.overallRating = tempSimPlayer.overallRating;
        yp.developmentHistory.push({
          date: dateStr,
          ovr: yp.overallRating,
          note: `Academy training progression (+${res.ovrDelta} OVR)`,
        });
      }
    }

    return { agedOutIds };
  }

  /**
   * Computes whether an academy player has genuinely earned CLUB_TRAINED status
   * from actual qualifying training history (>= 156 weeks at the club before age 21).
   */
  public static isClubTrainedEligible(yp: AcademyPlayer, clubId: string): boolean {
    const totalWeeks = yp.trainingHistory
      .filter((h) => h.clubId === clubId)
      .reduce((sum, h) => sum + h.weeksTrained, 0);
    return totalWeeks >= 156;
  }

  /**
   * Promotes an active academy player to the first-team SimPlayer pool,
   * preserving exact identity, attributes, DOB, nationality, and training history
   * without duplication or attribute regeneration.
   */
  public static promoteAcademyPlayer(params: {
    academy: ClubAcademyState;
    playerId: string;
    dateStr: string;
    existingPlayers: SimPlayer[];
    weeklyWageEur?: number;
  }): { success: boolean; reason?: string; promotedPlayer?: SimPlayer } {
    const { academy, playerId, dateStr, existingPlayers, weeklyWageEur } = params;

    const yp = academy.players.find((p) => p.id === playerId);
    if (!yp) {
      return { success: false, reason: 'Academy player not found.' };
    }
    if (yp.status !== 'ACTIVE') {
      return { success: false, reason: `Academy player cannot be promoted (status: ${yp.status}).` };
    }
    if (existingPlayers.some((p) => p.id === yp.id)) {
      return { success: false, reason: 'Player identity already exists in first-team squad.' };
    }

    yp.status = 'PROMOTED';
    yp.promotedDate = dateStr;
    yp.developmentHistory.push({
      date: dateStr,
      ovr: yp.overallRating,
      note: 'Promoted to first-team squad',
    });

    const clubTrained = this.isClubTrainedEligible(yp, yp.clubId);
    const provenancePayload = {
      isSynthetic: true,
      provenance: yp.provenance,
      intakeSeason: yp.intakeSeason,
      joinedDate: yp.joinedDate,
      promotedDate: dateStr,
      trainingHistory: yp.trainingHistory.map((t) => ({ ...t })),
      developmentHistory: yp.developmentHistory.map((d) => ({ ...d })),
      injuryHistory: yp.injuryHistory.map((i) => ({ ...i })),
      homeGrownStatus: clubTrained ? 'CLUB_TRAINED' : 'NONE',
    };

    const promotedPlayer: SimPlayer = {
      id: yp.id,
      name: yp.name,
      primaryPosition: yp.primaryPosition,
      overallRating: yp.overallRating,
      potentialRating: yp.potentialRating,
      condition: 100,
      cumulativeFatigue: 0,
      matchSharpness: 65,
      progressionXp: yp.progressionXp,
      attributes: { ...yp.attributes },
      clubId: yp.clubId,
      dateOfBirth: yp.dateOfBirth,
      age: this.calculateAge(yp.dateOfBirth, dateStr),
      nationality: yp.nationality,
      wageWeeklyEur: weeklyWageEur ?? Math.max(1200, yp.weeklyWageEur * 2),
      provenanceJson: JSON.stringify(provenancePayload),
    };

    existingPlayers.push(promotedPlayer);

    return { success: true, promotedPlayer };
  }

  public static releaseAcademyPlayer(params: {
    academy: ClubAcademyState;
    playerId: string;
    dateStr: string;
  }): { success: boolean; reason?: string } {
    const yp = params.academy.players.find((p) => p.id === params.playerId);
    if (!yp || yp.status !== 'ACTIVE') {
      return { success: false, reason: 'Active academy player not found.' };
    }
    yp.status = 'RELEASED';
    yp.developmentHistory.push({
      date: params.dateStr,
      ovr: yp.overallRating,
      note: 'Released from youth academy',
    });
    return { success: true };
  }

  /**
   * Selects eligible academy players for AI club promotion based on squad depth,
   * positional needs, readiness, potential, and financial affordability.
   */
  public static selectAiPromotionCandidates(params: {
    academy: ClubAcademyState;
    clubSquad: SimPlayer[];
    dateStr: string;
    season: string;
    canAffordWage: (weeklyWageEur: number) => boolean;
    maxPromotionsPerSeason?: number;
  }): Array<{ playerId: string; weeklyWageEur: number }> {
    const {
      academy,
      clubSquad,
      dateStr,
      season,
      canAffordWage,
      maxPromotionsPerSeason = 2,
    } = params;

    const seasonStartYear = parseInt(season.split('/')[0], 10) || parseInt(dateStr.slice(0, 4), 10);
    const seasonStartStr = `${seasonStartYear}-07-01`;
    const promotedThisSeason = academy.players.filter(
      (p) => p.status === 'PROMOTED' && p.promotedDate && p.promotedDate >= seasonStartStr
    ).length;

    const gkCount = clubSquad.filter((p) => p.primaryPosition === 'GK').length;
    const remainingSlots = maxPromotionsPerSeason - promotedThisSeason;
    if (remainingSlots <= 0 || (clubSquad.length >= 28 && gkCount >= 2) || clubSquad.length >= 32) {
      return [];
    }
    const posCounts = new Map<Position, number>();
    for (const p of clubSquad) {
      posCounts.set(p.primaryPosition, (posCounts.get(p.primaryPosition) || 0) + 1);
    }

    const candidates = academy.players
      .filter((yp) => {
        if (yp.status !== 'ACTIVE') return false;
        if (clubSquad.length >= 28 && yp.primaryPosition !== 'GK') return false;
        const age = this.calculateAge(yp.dateOfBirth, dateStr);
        const needPos = (posCounts.get(yp.primaryPosition) || 0) < 2;
        const urgentSquadNeed = clubSquad.length < 20 || (yp.primaryPosition === 'GK' && gkCount < 2);
        if (age < 16) return false;
        if (age === 16 && !urgentSquadNeed && yp.potentialRating < 78) return false;
        const minOvr = urgentSquadNeed ? 48 : 54;
        return yp.overallRating >= minOvr || (yp.potentialRating >= 76 && needPos);
      })
      .map((yp) => {
        const posNeedBonus = (posCounts.get(yp.primaryPosition) || 0) < 2 ? 12 : 0;
        const gkUrgentBonus = yp.primaryPosition === 'GK' && gkCount < 2 ? 25 : 0;
        const age = this.calculateAge(yp.dateOfBirth, dateStr);
        const ageBonus = age >= 18 ? 8 : 0;
        const score = yp.overallRating * 0.6 + yp.potentialRating * 0.4 + posNeedBonus + gkUrgentBonus + ageBonus;
        const weeklyWageEur = Math.max(1200, yp.weeklyWageEur * 2);
        return { playerId: yp.id, weeklyWageEur, score };
      })
      .sort((a, b) => b.score - a.score);

    const selected: Array<{ playerId: string; weeklyWageEur: number }> = [];
    for (const cand of candidates) {
      if (selected.length >= remainingSlots) break;
      if (canAffordWage(cand.weeklyWageEur)) {
        selected.push({ playerId: cand.playerId, weeklyWageEur: cand.weeklyWageEur });
      }
    }
    return selected;
  }

  /**
   * Transitions viable aged-out (19+) academy players into the unattached free-agent pool
   * without duplicating existing players.
   */
  public static releaseAgedOutToFreeAgency(params: {
    academy: ClubAcademyState;
    dateStr: string;
    existingPlayers: SimPlayer[];
  }): SimPlayer[] {
    const { academy, dateStr, existingPlayers } = params;
    const releasedFreeAgents: SimPlayer[] = [];

    for (const yp of academy.players) {
      if (yp.status !== 'AGED_OUT') continue;
      if (yp.potentialRating < 64 && yp.overallRating < 52) continue;
      if (existingPlayers.some((p) => p.id === yp.id)) continue;

      const provenancePayload = {
        isSynthetic: true,
        provenance: yp.provenance,
        intakeSeason: yp.intakeSeason,
        joinedDate: yp.joinedDate,
        graduatedDate: dateStr,
        trainingHistory: yp.trainingHistory,
        developmentHistory: yp.developmentHistory,
        injuryHistory: yp.injuryHistory,
        homeGrownStatus: 'NONE',
      };

      const freeAgent: SimPlayer = {
        id: yp.id,
        name: yp.name,
        primaryPosition: yp.primaryPosition,
        overallRating: yp.overallRating,
        potentialRating: yp.potentialRating,
        condition: 100,
        cumulativeFatigue: 0,
        matchSharpness: 55,
        progressionXp: yp.progressionXp,
        attributes: yp.attributes,
        clubId: undefined,
        dateOfBirth: yp.dateOfBirth,
        age: this.calculateAge(yp.dateOfBirth, dateStr),
        nationality: yp.nationality,
        wageWeeklyEur: Math.max(800, yp.weeklyWageEur),
        provenanceJson: JSON.stringify(provenancePayload),
      };

      yp.status = 'RELEASED';
      yp.developmentHistory.push({
        date: dateStr,
        ovr: yp.overallRating,
        note: 'Graduated from academy into free agency',
      });
      existingPlayers.push(freeAgent);
      releasedFreeAgents.push(freeAgent);
    }

    return releasedFreeAgents;
  }

  private static calculateAge(dob: string, refDate: string): number {
    const b = new Date(`${dob}T00:00:00Z`);
    const r = new Date(`${refDate}T00:00:00Z`);
    let age = r.getUTCFullYear() - b.getUTCFullYear();
    const m = r.getUTCMonth() - b.getUTCMonth();
    if (m < 0 || (m === 0 && r.getUTCDate() < b.getUTCDate())) {
      age--;
    }
    return age;
  }
}
