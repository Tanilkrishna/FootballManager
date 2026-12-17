import type { SimClub, SimCompetition, SimPlayer, StandingEntry, Fixture } from '../types/index.js';
import type { ClubFinances } from '../transfer/transfer-types.js';
import type {
  BoardEvaluationRecord,
  BoardEvaluationWeights,
  BoardObjective,
  BoardRenewalOffer,
  BoardState,
  JobSecurityStatus,
} from './career-types.js';
import { ManagerContractEngine } from './manager-contract-engine.js';

export const DEFAULT_BOARD_WEIGHTS: BoardEvaluationWeights = {
  LEAGUE: 0.35,
  RECENT_FORM: 0.15,
  FINANCIAL: 0.20,
  CUP_CONTINENTAL: 0.15,
  YOUTH_SQUAD: 0.10,
  STRATEGIC: 0.05,
};

export const DEFAULT_CONFIDENCE_THRESHOLDS = {
  SECURE: 65,
  UNDER_REVIEW: 45,
  UNDER_PRESSURE: 30,
  AT_RISK: 15,
};

export class BoardEngine {
  public static getJobSecurityForConfidence(confidence: number): JobSecurityStatus {
    if (confidence >= DEFAULT_CONFIDENCE_THRESHOLDS.SECURE) return 'SECURE';
    if (confidence >= DEFAULT_CONFIDENCE_THRESHOLDS.UNDER_REVIEW) return 'UNDER_REVIEW';
    if (confidence >= DEFAULT_CONFIDENCE_THRESHOLDS.UNDER_PRESSURE) return 'UNDER_PRESSURE';
    return 'AT_RISK';
  }

  /**
   * Generates simulation-initialized, competition-aware board objectives for an employment stint.
   */
  public static generateObjectives(params: {
    stintId: string;
    club: SimClub;
    season: string;
    leagueStandings: StandingEntry[];
    competitions: SimCompetition[];
    clubPlayers: SimPlayer[];
    clubFinances?: ClubFinances;
  }): BoardObjective[] {
    const { stintId, club, season, leagueStandings, clubPlayers, clubFinances } = params;
    const teamCount = Math.max(10, leagueStandings.length || 20);

    // Expected league rank based on club reputation relative to league
    const rep = club.reputation || 60;
    let targetRank: number;
    let leagueDesc: string;
    if (rep >= 82) {
      targetRank = Math.max(1, Math.round(teamCount * 0.15));
      leagueDesc = `Challenge for the title / finish Top ${targetRank}`;
    } else if (rep >= 72) {
      targetRank = Math.max(4, Math.round(teamCount * 0.30));
      leagueDesc = `Qualify for continental places (Top ${targetRank})`;
    } else if (rep >= 60) {
      targetRank = Math.max(6, Math.round(teamCount * 0.55));
      leagueDesc = `Achieve a comfortable mid-table finish (Top ${targetRank})`;
    } else {
      targetRank = Math.max(10, teamCount - 3);
      leagueDesc = `Avoid relegation (Finish ${targetRank}th or higher)`;
    }

    const objectives: BoardObjective[] = [
      {
        id: `obj_${stintId}_${season}_league`,
        stintId,
        clubId: club.id,
        season,
        category: 'LEAGUE',
        description: leagueDesc,
        priority: 'CRITICAL',
        targetValue: targetRank,
        currentValue: targetRank,
        evaluationPeriod: 'SEASONAL',
        status: 'IN_PROGRESS',
        isSimulated: true,
        dataSource: 'SIMULATION_INITIALIZED',
      },
      {
        id: `obj_${stintId}_${season}_financial`,
        stintId,
        clubId: club.id,
        season,
        category: 'FINANCIAL',
        description: 'Maintain wage-budget discipline and avoid severe cash deficit',
        priority: 'HIGH',
        targetValue: clubFinances ? clubFinances.weeklyWageBudgetEur : 100000,
        currentValue: clubFinances ? clubFinances.committedWeeklyWagesEur : 0,
        evaluationPeriod: 'MONTHLY',
        status: 'ON_TRACK',
        isSimulated: true,
        dataSource: 'SIMULATION_INITIALIZED',
      },
    ];

    const youthCount = clubPlayers.filter((p) => (p.age ?? 24) <= 21).length;
    if (youthCount >= 2) {
      objectives.push({
        id: `obj_${stintId}_${season}_youth`,
        stintId,
        clubId: club.id,
        season,
        category: 'YOUTH_SQUAD',
        description: 'Integrate U21 prospects into matchday squads',
        priority: 'MEDIUM',
        targetValue: 10,
        currentValue: 0,
        evaluationPeriod: 'SEASONAL',
        status: 'IN_PROGRESS',
        isSimulated: true,
        dataSource: 'SIMULATION_INITIALIZED',
      });
    }

    objectives.push({
      id: `obj_${stintId}_${season}_strategic`,
      stintId,
      clubId: club.id,
      season,
      category: 'STRATEGIC',
      description: 'Maintain squad competitiveness and tactical cohesion',
      priority: 'LOW',
      targetValue: 50,
      currentValue: 50,
      evaluationPeriod: 'SEASONAL',
      status: 'ON_TRACK',
      isSimulated: true,
      dataSource: 'SIMULATION_INITIALIZED',
    });

    if (params.competitions.some((c) => c.format === 'KNOCKOUT' || c.format === 'TWO_LEGGED_KNOCKOUT')) {
      objectives.push({
        id: `obj_${stintId}_${season}_cup`,
        stintId,
        clubId: club.id,
        season,
        category: 'DOMESTIC_CUP',
        description: rep >= 75 ? 'Reach the domestic cup semi-finals' : 'Make a respectable domestic cup run',
        priority: rep >= 75 ? 'HIGH' : 'LOW',
        targetValue: rep >= 75 ? 4 : 2,
        currentValue: 0,
        evaluationPeriod: 'SEASONAL',
        status: 'IN_PROGRESS',
        isSimulated: true,
        dataSource: 'SIMULATION_INITIALIZED',
      });
    }

    objectives.push({
      id: `obj_${stintId}_${season}_transfer_policy`,
      stintId,
      clubId: club.id,
      season,
      category: 'TRANSFER_POLICY',
      description: rep >= 75 ? 'Sign first-team quality within transfer budget' : 'Operate sustainably in the transfer market',
      priority: 'MEDIUM',
      targetValue: clubFinances ? clubFinances.transferBudgetEur : 5000000,
      currentValue: clubFinances ? clubFinances.transferSpendingSeasonEur : 0,
      evaluationPeriod: 'SEASONAL',
      status: 'ON_TRACK',
      isSimulated: true,
      dataSource: 'SIMULATION_INITIALIZED',
    });

    return objectives;
  }

  public static createInitialBoardState(params: {
    stintId: string;
    club: SimClub;
    season: string;
    leagueStandings: StandingEntry[];
    competitions: SimCompetition[];
    clubPlayers: SimPlayer[];
    clubFinances?: ClubFinances;
  }): BoardState {
    return {
      stintId: params.stintId,
      clubId: params.club.id,
      confidence: 60,
      matchesEvaluatedInStint: 0,
      objectives: this.generateObjectives(params),
      evaluations: [],
      completedEvaluationIds: [],
      pendingRenewalOffer: null,
      supporterConfidence: 65,
      supporterReasons: [],
      processedSupporterEventKeys: [],
    };
  }

  public static ensureSupporterState(boardState: BoardState): number {
    if (typeof boardState.supporterConfidence !== 'number' || !Number.isFinite(boardState.supporterConfidence)) {
      boardState.supporterConfidence = 65;
    }
    if (!Array.isArray(boardState.supporterReasons)) {
      boardState.supporterReasons = [];
    }
    if (!Array.isArray(boardState.processedSupporterEventKeys)) {
      boardState.processedSupporterEventKeys = [];
    }
    return boardState.supporterConfidence;
  }

  /**
   * Idempotently updates supporter confidence (distinct from board confidence).
   */
  public static updateSupporterConfidence(params: {
    boardState: BoardState;
    eventKey: string;
    date: string;
    reason: string;
    delta: number;
  }): boolean {
    const { boardState, eventKey, date, reason, delta } = params;
    this.ensureSupporterState(boardState);
    if (boardState.processedSupporterEventKeys!.includes(eventKey)) {
      return false;
    }

    const boundedDelta = Math.max(-10, Math.min(10, Math.round(delta)));
    boardState.supporterConfidence = Math.max(
      5,
      Math.min(98, Math.round((boardState.supporterConfidence ?? 65) + boundedDelta))
    );

    boardState.supporterReasons!.unshift({
      eventKey,
      date,
      reason,
      delta: boundedDelta,
    });
    if (boardState.supporterReasons!.length > 10) {
      boardState.supporterReasons!.length = 10;
    }

    boardState.processedSupporterEventKeys!.push(eventKey);
    if (boardState.processedSupporterEventKeys!.length > 80) {
      boardState.processedSupporterEventKeys!.shift();
    }
    return true;
  }

  /**
   * Evaluates board confidence deterministically with normalized weights and bounded smoothing.
   * Idempotent via `evaluationId`.
   */
  public static evaluate(params: {
    boardState: BoardState;
    evaluationId: string;
    date: string;
    type: 'MONTHLY' | 'SEASONAL';
    standings: StandingEntry[];
    recentFixtures: Fixture[];
    clubFinances?: ClubFinances;
    managerWeeklyWageEur: number;
    matchesManagedInStint: number;
    weights?: BoardEvaluationWeights;
    boardPatienceMultiplier?: number;
  }): { record: BoardEvaluationRecord | null; shouldDismiss: boolean } {
    const {
      boardState,
      evaluationId,
      date,
      type,
      standings,
      recentFixtures,
      clubFinances,
      managerWeeklyWageEur,
      matchesManagedInStint,
      weights = DEFAULT_BOARD_WEIGHTS,
      boardPatienceMultiplier = 1.0,
    } = params;

    if (boardState.completedEvaluationIds.includes(evaluationId)) {
      return { record: null, shouldDismiss: false };
    }

    boardState.matchesEvaluatedInStint = matchesManagedInStint;

    const categoryScores: Record<string, number> = {};
    const rawWeights: Record<string, number> = {};

    // 1. League performance relative to expectations (35%)
    const leagueObj = boardState.objectives.find((o) => o.category === 'LEAGUE');
    const standingIdx = standings.findIndex((s) => s.clubId === boardState.clubId);
    if (leagueObj && standingIdx >= 0 && standings[standingIdx].played > 0) {
      const actualPos = standingIdx + 1;
      leagueObj.currentValue = actualPos;
      const diff = leagueObj.targetValue - actualPos; // positive = better than target
      const score = Math.max(0, Math.min(100, 62 + diff * 5));
      leagueObj.status = actualPos <= leagueObj.targetValue ? 'ON_TRACK' : actualPos <= leagueObj.targetValue + 3 ? 'IN_PROGRESS' : 'AT_RISK';
      categoryScores.LEAGUE = score;
      rawWeights.LEAGUE = weights.LEAGUE;
    }

    // 2. Recent 5-match form (15%)
    const completedRecent = recentFixtures
      .filter((f) => f.status === 'COMPLETED' && (f.homeClubId === boardState.clubId || f.awayClubId === boardState.clubId))
      .slice(-5);
    if (completedRecent.length > 0) {
      let pts = 0;
      for (const f of completedRecent) {
        const isHome = f.homeClubId === boardState.clubId;
        const gf = isHome ? (f.homeScore ?? 0) : (f.awayScore ?? 0);
        const ga = isHome ? (f.awayScore ?? 0) : (f.homeScore ?? 0);
        if (gf > ga) pts += 3;
        else if (gf === ga) pts += 1;
      }
      categoryScores.RECENT_FORM = Math.round((pts / (completedRecent.length * 3)) * 100);
      rawWeights.RECENT_FORM = weights.RECENT_FORM;
    }

    // 3. Financial management including manager wage obligations (20%)
    const finObj = boardState.objectives.find((o) => o.category === 'FINANCIAL');
    if (clubFinances) {
      const totalPersonnelWeekly = clubFinances.committedWeeklyWagesEur + managerWeeklyWageEur;
      const budgetRatio = clubFinances.weeklyWageBudgetEur > 0 ? totalPersonnelWeekly / clubFinances.weeklyWageBudgetEur : 1;
      let finScore = budgetRatio <= 1.0 ? 80 : Math.max(15, Math.round(80 - (budgetRatio - 1.0) * 120));
      if (clubFinances.balanceEur < 0) finScore = Math.max(10, finScore - 25);
      if (finObj) {
        finObj.currentValue = totalPersonnelWeekly;
        finObj.status = finScore >= 60 ? 'ON_TRACK' : 'AT_RISK';
      }
      categoryScores.FINANCIAL = finScore;
      rawWeights.FINANCIAL = weights.FINANCIAL;
    }

    // 4. Strategic / Youth if present
    const youthObj = boardState.objectives.find((o) => o.category === 'YOUTH_SQUAD');
    if (youthObj) {
      categoryScores.YOUTH_SQUAD = youthObj.status === 'ACHIEVED' ? 90 : 60;
      rawWeights.YOUTH_SQUAD = weights.YOUTH_SQUAD;
    }
    const stratObj = boardState.objectives.find((o) => o.category === 'STRATEGIC');
    if (stratObj) {
      categoryScores.STRATEGIC = 65;
      rawWeights.STRATEGIC = weights.STRATEGIC;
    }
    const transferObj = boardState.objectives.find((o) => o.category === 'TRANSFER_POLICY');
    if (transferObj && clubFinances) {
      transferObj.currentValue = clubFinances.transferSpendingSeasonEur;
      const withinBudget = clubFinances.transferSpendingSeasonEur <= Math.max(1, transferObj.targetValue * 1.15);
      transferObj.status = withinBudget ? 'ON_TRACK' : 'AT_RISK';
    }
    const cupObj = boardState.objectives.find((o) => o.category === 'DOMESTIC_CUP');
    if (cupObj) {
      categoryScores.CUP_CONTINENTAL = cupObj.status === 'ACHIEVED' ? 88 : 62;
      rawWeights.CUP_CONTINENTAL = weights.CUP_CONTINENTAL;
    }

    // Normalize weights across applicable categories
    const weightSum = Object.values(rawWeights).reduce((acc, w) => acc + w, 0);
    const appliedWeights: Record<string, number> = {};
    let targetConfidence = boardState.confidence;

    if (weightSum > 0) {
      let weightedSum = 0;
      for (const [k, w] of Object.entries(rawWeights)) {
        const normW = w / weightSum;
        appliedWeights[k] = Math.round(normW * 1000) / 1000;
        weightedSum += categoryScores[k] * normW;
      }
      targetConfidence = Math.round(weightedSum);
    }

    // Bounded deterministic smoothing: max +/- 12 per monthly evaluation (prevent knee-jerk swings)
    const rawDelta = targetConfidence - boardState.confidence;
    const maxStep = type === 'SEASONAL' ? 18 : 12;
    const penaltyFactor =
      boardPatienceMultiplier !== 1.0
        ? Math.max(0.7, Math.min(1.35, 2.0 - boardPatienceMultiplier))
        : 1.0;
    let scaledDelta = Math.round(rawDelta * 0.45);
    if (scaledDelta < 0) {
      scaledDelta = Math.round(scaledDelta * penaltyFactor);
    }
    const maxNegStep = Math.round(maxStep * penaltyFactor);
    const boundedDelta = Math.max(-maxNegStep, Math.min(maxStep, scaledDelta));
    const prevConfidence = boardState.confidence;
    const newConfidence = Math.max(0, Math.min(100, prevConfidence + boundedDelta));
    boardState.confidence = newConfidence;

    const jobSecurityAfter = this.getJobSecurityForConfidence(newConfidence);
    const dismissThreshold = Math.max(
      10,
      Math.min(22, DEFAULT_CONFIDENCE_THRESHOLDS.AT_RISK + Math.round((1.0 - boardPatienceMultiplier) * 18))
    );
    const shouldDismiss =
      newConfidence < dismissThreshold &&
      matchesManagedInStint >= 8 &&
      boardState.evaluations.length >= 2;

    const record: BoardEvaluationRecord = {
      evaluationId,
      stintId: boardState.stintId,
      clubId: boardState.clubId,
      date,
      type,
      previousConfidence: prevConfidence,
      newConfidence,
      delta: newConfidence - prevConfidence,
      categoryScores,
      appliedWeights,
      jobSecurityAfter,
      summary: `Board ${type.toLowerCase()} review: confidence ${prevConfidence} -> ${newConfidence} (${jobSecurityAfter}).`,
    };

    boardState.completedEvaluationIds.push(evaluationId);
    boardState.evaluations.unshift(record);
    return { record, shouldDismiss };
  }

  public static createRenewalOfferIfEligible(params: {
    boardState: BoardState;
    contractId: string;
    currentDate: string;
    contractEndDate: string;
    currentWageEur: number;
  }): BoardRenewalOffer | null {
    const { boardState, contractId, currentDate, contractEndDate, currentWageEur } = params;
    if (boardState.pendingRenewalOffer && boardState.pendingRenewalOffer.status === 'PENDING') {
      return null;
    }
    const weeksLeft = ManagerContractEngine.weeksRemaining(currentDate, contractEndDate);
    if (weeksLeft > 26 || boardState.confidence < 55) return null;

    const raiseFactor = boardState.confidence >= 75 ? 1.15 : 1.05;
    const offer: BoardRenewalOffer = {
      id: `ren_${contractId}_${currentDate}`,
      stintId: boardState.stintId,
      clubId: boardState.clubId,
      offeredDate: currentDate,
      expiresDate: new Date(new Date(`${currentDate}T00:00:00.000Z`).getTime() + 28 * 86400000).toISOString().slice(0, 10),
      weeklyWageEur: Math.round((currentWageEur * raiseFactor) / 100) * 100,
      durationYears: 2,
      signingBonusEur: Math.round(currentWageEur * 4),
      status: 'PENDING',
      counterRoundsUsed: 0,
      maxCounterRounds: 2,
    };
    boardState.pendingRenewalOffer = offer;
    return offer;
  }
}
