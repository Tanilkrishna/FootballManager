import { SimPlayer, TacticalSetup, TeamLineup } from '../types/index.js';
import { CongestionCheckResult } from '../calendar/types.js';
import {
  ManagerProfile,
  MatchStateSnapshot,
  SerializedManagerData,
  SquadSelectionResult,
  SubstitutionDecision,
  TacticalDecisionContext,
} from './manager-types.js';
import { FormationSelector } from './formation-selector.js';
import { TacticalEngine } from './tactical-engine.js';
import { SquadSelector } from './squad-selector.js';
import { RotationEngine } from './rotation-engine.js';
import { SubstitutionEngine } from './substitution-engine.js';

export type ManagerLogCategory = 'ROUTINE_AI' | 'MILESTONE' | 'HUMAN' | 'TRANSFER_CONTRACT';

export interface ManagerDecisionSummary {
  totalDecisions: number;
  formationSelections: number;
  substitutions: number;
  tacticalAdaptations: number;
  transferEvaluations: number;
  otherRoutine: number;
}

const MAX_ROUTINE_AI_BUFFER = 25;

export class AIManager {
  private _profile: ManagerProfile;
  private _decisionLog: string[] = [];
  private _routineAiBuffer: string[] = [];
  private _decisionLogOffset = 0;
  private _decisionSummary: ManagerDecisionSummary = {
    totalDecisions: 0,
    formationSelections: 0,
    substitutions: 0,
    tacticalAdaptations: 0,
    transferEvaluations: 0,
    otherRoutine: 0,
  };

  constructor(profile: ManagerProfile) {
    this._profile = profile;
  }

  public get profile(): ManagerProfile {
    return this._profile;
  }

  public get clubId(): string {
    return this._profile.clubId;
  }

  public get name(): string {
    return this._profile.name;
  }

  public get decisionLog(): string[] {
    return this._decisionLog.length > 0 ? [...this._decisionLog] : [...this._routineAiBuffer];
  }

  public get routineAiBuffer(): string[] {
    return [...this._routineAiBuffer];
  }

  public get decisionSummary(): ManagerDecisionSummary {
    return { ...this._decisionSummary };
  }

  public logDecision(decision: string, category: ManagerLogCategory = 'MILESTONE'): void {
    this._decisionSummary.totalDecisions += 1;
    if (decision.includes('Formation') || decision.includes('Match Selection')) {
      this._decisionSummary.formationSelections += 1;
    } else if (decision.includes('Sub')) {
      this._decisionSummary.substitutions += 1;
    } else if (decision.includes('Adaptation') || decision.includes('Mentality') || decision.includes('Tactic')) {
      this._decisionSummary.tacticalAdaptations += 1;
    } else if (decision.includes('Transfer') || decision.includes('Contract') || decision.includes('Bid')) {
      this._decisionSummary.transferEvaluations += 1;
    } else {
      this._decisionSummary.otherRoutine += 1;
    }

    if (category === 'ROUTINE_AI') {
      this._routineAiBuffer.push(decision);
      if (this._routineAiBuffer.length > MAX_ROUTINE_AI_BUFFER) {
        this._routineAiBuffer.splice(0, this._routineAiBuffer.length - MAX_ROUTINE_AI_BUFFER);
      }
      return;
    }

    // Meaningful / milestone / human / transfer-contract logs are preserved for durable archival
    this._decisionLog.push(decision);
  }

  /**
   * Prepares the team lineup for an upcoming match, executing rotation,
   * formation selection, tactical strategy, and squad selection.
   */
  public prepareMatchSelection(
    squad: SimPlayer[],
    context?: TacticalDecisionContext,
    congestion?: CongestionCheckResult
  ): { lineup: TeamLineup; selectionDetails: SquadSelectionResult } {
    // 1. Rotation assessment
    const { restedPlayerIds, assessments } = RotationEngine.evaluateSquadRotation(
      squad,
      this._profile,
      congestion,
      context
    );

    for (const a of assessments) {
      if (a.shouldRest) {
        this.logDecision(`[Rotation] Player ${a.player.name} (${a.importance}): ${a.reason}`, 'ROUTINE_AI');
      }
    }

    // 2. Formation selection
    const { formation, reason: formationReason } = FormationSelector.selectOptimalFormation(
      squad,
      this._profile,
      context
    );
    this.logDecision(`[Formation] Selected ${formation}. Reason: ${formationReason}`, 'ROUTINE_AI');

    // 3. Tactical strategy
    const tactics = TacticalEngine.decideTactics(this._profile, formation, context);
    this.logDecision(
      `[Tactics] Mentality: ${tactics.mentality}, Tempo: ${tactics.tempo}, Pressing: ${tactics.pressingIntensity}, DefLine: ${tactics.defensiveLine}`,
      'ROUTINE_AI'
    );

    // 4. Squad selection (Starters & Substitutes)
    const selectionDetails = SquadSelector.selectSquad(
      squad,
      formation,
      this._profile,
      restedPlayerIds,
      context?.competitionId
    );

    for (const [id, expl] of Object.entries(selectionDetails.selectionExplanation)) {
      this.logDecision(`[Selection] ${id}: ${expl}`, 'ROUTINE_AI');
    }

    const lineup: TeamLineup = {
      clubId: this.clubId,
      clubName: this._profile.name,
      tactics,
      starters: selectionDetails.starters,
      substitutes: selectionDetails.substitutes,
    };

    return { lineup, selectionDetails };
  }

  /**
   * Evaluates match state during live simulation to make substitution decisions.
   */
  public makeSubstitutionDecision(snapshot: MatchStateSnapshot): SubstitutionDecision {
    const decision = SubstitutionEngine.evaluateSubstitution(snapshot, this._profile);
    if (decision.shouldSubstitute && decision.reason) {
      this.logDecision(`[In-Match Sub min ${snapshot.minute}] ${decision.reason}`, 'ROUTINE_AI');
    }
    return decision;
  }

  /**
   * Evaluates deterministic tactical adaptation at simulation boundaries (not per-HTTP request).
   */
  public evaluateInMatchAdaptation(
    snapshot: MatchStateSnapshot,
    opponentTactics?: TacticalSetup
  ): { tacticalAdjustment?: Partial<TacticalSetup>; reason?: string } {
    const scoreDiff = snapshot.scoreFor - snapshot.scoreAgainst;
    const min = snapshot.minute;
    const cur = snapshot.currentTactics;
    const avgCond =
      snapshot.activePlayers.length > 0
        ? snapshot.activePlayers.reduce((s, p) => s + (p.condition ?? 100), 0) / snapshot.activePlayers.length
        : 100;

    // 1. Trailing late in the match -> push higher
    if (scoreDiff < 0 && min >= 60) {
      const targetMentality = min >= 75 || scoreDiff <= -2 ? 'VERY_ATTACKING' : 'ATTACKING';
      if (cur.mentality !== targetMentality || cur.pressingIntensity !== 'HIGH') {
        const adj: Partial<TacticalSetup> = {
          mentality: targetMentality,
          pressingIntensity: avgCond >= 62 ? 'HIGH' : cur.pressingIntensity,
          tempo: min >= 70 ? 'FAST' : cur.tempo,
        };
        const reason = `Trailing ${snapshot.scoreFor}-${snapshot.scoreAgainst} at ${min}': pushing ${targetMentality.toLowerCase().replace('_', ' ')}`;
        this.logDecision(`[AI Adaptation min ${min}] ${reason}`, 'ROUTINE_AI');
        return { tacticalAdjustment: adj, reason };
      }
    }

    // 2. Protecting a 1-goal lead late -> tighten defense & regroup
    if (scoreDiff === 1 && min >= 75) {
      if (cur.mentality !== 'DEFENSIVE' && cur.mentality !== 'VERY_DEFENSIVE') {
        const adj: Partial<TacticalSetup> = {
          mentality: 'DEFENSIVE',
          defensiveLine: 'DEEP',
          pressingIntensity: 'BALANCED',
          tempo: 'SLOW',
        };
        const reason = `Protecting ${snapshot.scoreFor}-${snapshot.scoreAgainst} lead at ${min}': dropping into a compact defensive block`;
        this.logDecision(`[AI Adaptation min ${min}] ${reason}`, 'ROUTINE_AI');
        return { tacticalAdjustment: adj, reason };
      }
    }

    // 3. Countering opponent extreme tactical posture at half-time or 60'
    if (opponentTactics && (min === 45 || min === 60)) {
      if (opponentTactics.defensiveLine === 'HIGH' && cur.passingStyle !== 'DIRECT') {
        const adj: Partial<TacticalSetup> = {
          passingStyle: 'DIRECT',
          buildUp: 'FAST_TRANSITION',
        };
        const reason = `Exploiting opponent's high defensive line with direct transitions`;
        this.logDecision(`[AI Adaptation min ${min}] ${reason}`, 'ROUTINE_AI');
        return { tacticalAdjustment: adj, reason };
      }
      if (opponentTactics.mentality === 'VERY_ATTACKING' && scoreDiff >= 0 && cur.counterAttack !== true) {
        const adj: Partial<TacticalSetup> = {
          counterAttack: true,
          defensiveLine: 'DEEP',
        };
        const reason = `Setting up to counter-attack against opponent's aggressive push`;
        this.logDecision(`[AI Adaptation min ${min}] ${reason}`, 'ROUTINE_AI');
        return { tacticalAdjustment: adj, reason };
      }
    }

    // 4. Fatigue management: reduce high press if squad average condition drops below 62
    if (avgCond < 62 && cur.pressingIntensity === 'HIGH') {
      const adj: Partial<TacticalSetup> = {
        pressingIntensity: 'BALANCED',
        tempo: 'NORMAL',
      };
      const reason = `Lowering pressing intensity to manage squad fatigue`;
      this.logDecision(`[AI Adaptation min ${min}] ${reason}`, 'ROUTINE_AI');
      return { tacticalAdjustment: adj, reason };
    }

    return {};
  }

  public serialize(): SerializedManagerData {
    return {
      profile: this._profile,
      decisionLog: this._decisionLog,
      ...(this._routineAiBuffer.length > 0 ? { routineAiBuffer: this._routineAiBuffer } : {}),
      ...(this._decisionSummary.totalDecisions > 0 ? { decisionSummary: this._decisionSummary } : {}),
      ...(this._decisionLogOffset > 0 ? { decisionLogOffset: this._decisionLogOffset } : {}),
    } as SerializedManagerData;
  }

  /**
   * Non-destructively partitions meaningful decision logs into an active operational tail
   * and older overflow entries ready for idempotent archival. Routine AI diagnostics stay bounded in _routineAiBuffer.
   */
  public partitionDecisionLogs(
    keepRecent: number = 50
  ): {
    activeData: SerializedManagerData;
    overflowEntries: Array<{ managerId: string; clubId: string; seqIndex: number; entryText: string }>;
  } {
    const total = this._decisionLog.length;
    if (total <= keepRecent) {
      return {
        activeData: this.serialize(),
        overflowEntries: [],
      };
    }

    const cutoff = total - keepRecent;
    const overflowEntries: Array<{ managerId: string; clubId: string; seqIndex: number; entryText: string }> = [];
    for (let i = 0; i < cutoff; i++) {
      overflowEntries.push({
        managerId: this._profile.id,
        clubId: this._profile.clubId,
        seqIndex: this._decisionLogOffset + i,
        entryText: this._decisionLog[i],
      });
    }

    return {
      activeData: {
        profile: this._profile,
        decisionLog: this._decisionLog.slice(cutoff),
        ...(this._routineAiBuffer.length > 0 ? { routineAiBuffer: this._routineAiBuffer } : {}),
        ...(this._decisionSummary.totalDecisions > 0 ? { decisionSummary: this._decisionSummary } : {}),
        decisionLogOffset: this._decisionLogOffset + cutoff,
      } as SerializedManagerData,
      overflowEntries,
    };
  }

  /**
   * Trims already-archived decision log entries after durable storage commit.
   */
  public commitDecisionLogArchive(archivedCount: number): void {
    if (archivedCount <= 0) return;
    const count = Math.min(archivedCount, this._decisionLog.length);
    this._decisionLog.splice(0, count);
    this._decisionLogOffset += count;
  }

  public static deserialize(data: SerializedManagerData): AIManager {
    const mgr = new AIManager(data.profile);
    mgr._decisionLog = [...(data.decisionLog || [])];
    const anyData = data as SerializedManagerData & {
      routineAiBuffer?: string[];
      decisionSummary?: ManagerDecisionSummary;
    };
    mgr._routineAiBuffer = anyData.routineAiBuffer ? [...anyData.routineAiBuffer].slice(-MAX_ROUTINE_AI_BUFFER) : [];
    if (anyData.decisionSummary) {
      mgr._decisionSummary = { ...anyData.decisionSummary };
    }
    mgr._decisionLogOffset = data.decisionLogOffset ?? 0;
    return mgr;
  }
}
