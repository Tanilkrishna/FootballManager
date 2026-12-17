import {
  MatchStats,
  Position,
  SimPlayer,
  TacticalSetup,
  TeamLineup,
} from '../types/index.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import { MatchStateSnapshot, SubstitutionDecision } from '../manager/manager-types.js';
import {
  DetailedMatchEvent,
  DetailedMatchResult,
  MatchCompetitionRules,
  MatchEventType,
  MatchPenaltyAttempt,
  MatchPhase,
} from './match-types.js';
import { MatchPhaseEngine } from './match-phase-engine.js';
import { PenaltyShootoutEngine } from './penalty-shootout.js';
import {
  PerformanceTracker,
  PlayerPerformanceEngine,
} from './player-performance-engine.js';
import {
  type InMatchPlayer,
  type MatchSimulationConfig,
  simulateMatchMinute,
  computePossessionSplit,
  distributePlayerPasses,
  executePlayerSubstitution,
  generateSimpleHash,
} from './match-kernel.js';

export const INTERACTIVE_SESSION_SCHEMA_VERSION = 1;
export const INTERACTIVE_SESSION_ENGINE_VERSION = '1.0.0-matchsim';

export interface GroupedSubstitutionItem {
  playerOutId: string;
  playerInId: string;
  assignedPosition?: Position;
  isConcussionSub?: boolean;
}

export interface TacticalLogEntry {
  minute: number;
  phase: MatchPhase;
  clubId: string;
  adjustment: Partial<TacticalSetup>;
}

export interface InteractiveMatchSnapshot {
  schemaVersion: number;
  engineVersion: string;
  simulationId: string;
  careerId: string;
  fixtureId: string;
  competitionId: string;
  season: string;
  phase: MatchPhase;
  minute: number;
  addedMinute?: number;
  isPausedAtBreak: boolean;
  homeClub: {
    id: string;
    name: string;
    score: number;
    tactics: TacticalSetup;
    activePlayers: InMatchPlayer[];
    benchPlayers: InMatchPlayer[];
    subsUsed: number;
    maxSubs: number;
    windowsUsed: number;
    maxWindows: number;
  };
  awayClub: {
    id: string;
    name: string;
    score: number;
    tactics: TacticalSetup;
    activePlayers: InMatchPlayer[];
    benchPlayers: InMatchPlayer[];
    subsUsed: number;
    maxSubs: number;
    windowsUsed: number;
    maxWindows: number;
  };
  rules: MatchCompetitionRules;
  stats: MatchStats;
  events: DetailedMatchEvent[];
  regularTimeHomeScore: number;
  regularTimeAwayScore: number;
  extraTimePlayed: boolean;
  penaltyShootoutPlayed: boolean;
  penaltyHomeScore?: number;
  penaltyAwayScore?: number;
  winnerClubId?: string;
}

export interface SerializedInteractiveMatchSession {
  schemaVersion: number;
  engineVersion: string;
  seed: number;
  prngState: number;
  careerId: string;
  fixtureId: string;
  rules: MatchCompetitionRules;
  phase: MatchPhase;
  minute: number;
  addedMinute?: number;
  firstHalfAddedTime: number;
  secondHalfAddedTime: number;
  etFirstHalfAddedTime: number;
  etSecondHalfAddedTime: number;
  currentAddedTick: number;
  homeLineup: TeamLineup;
  awayLineup: TeamLineup;
  homeTactics: TacticalSetup;
  awayTactics: TacticalSetup;
  homeActive: InMatchPlayer[];
  awayActive: InMatchPlayer[];
  homeBench: InMatchPlayer[];
  awayBench: InMatchPlayer[];
  substitutedOutIds: string[];
  homeMaxSubs: number;
  awayMaxSubs: number;
  homeSubsRemaining: number;
  awaySubsRemaining: number;
  homeMaxWindows: number;
  awayMaxWindows: number;
  homeWindowsUsed: number;
  awayWindowsUsed: number;
  stats: MatchStats;
  events: DetailedMatchEvent[];
  eventSeq: number;
  trackers: Array<[string, PerformanceTracker]>;
  regularTimeHomeScore: number;
  regularTimeAwayScore: number;
  extraTimePlayed: boolean;
  extraTimeHomeScore?: number;
  extraTimeAwayScore?: number;
  penaltyShootoutPlayed: boolean;
  penaltyHomeScore?: number;
  penaltyAwayScore?: number;
  penaltyAttempts?: MatchPenaltyAttempt[];
  winnerClubId?: string;
  startedAt: string;
  completedAt?: string;
  tacticalLog: TacticalLogEntry[];
  aiAdaptedBoundaries: number[];
}

export interface AIInMatchCallbacks {
  homeSubDecider?: (snapshot: MatchStateSnapshot) => SubstitutionDecision;
  awaySubDecider?: (snapshot: MatchStateSnapshot) => SubstitutionDecision;
  homeTacticsAdapter?: (snapshot: MatchStateSnapshot, opponentTactics: TacticalSetup) => { tacticalAdjustment?: Partial<TacticalSetup>; reason?: string };
  awayTacticsAdapter?: (snapshot: MatchStateSnapshot, opponentTactics: TacticalSetup) => { tacticalAdjustment?: Partial<TacticalSetup>; reason?: string };
}

export class InteractiveMatchSession {
  private prng: DeterministicPRNG;
  private phaseEngine: MatchPhaseEngine;
  private seed: number;
  private careerId: string;
  private fixtureId: string;
  private rules: MatchCompetitionRules;
  private minute: number;
  private addedMinute?: number;
  private firstHalfAddedTime: number;
  private secondHalfAddedTime: number;
  private etFirstHalfAddedTime: number;
  private etSecondHalfAddedTime: number;
  private currentAddedTick: number;
  private homeLineup: TeamLineup;
  private awayLineup: TeamLineup;
  private homeTactics: TacticalSetup;
  private awayTactics: TacticalSetup;
  private homeActive: InMatchPlayer[];
  private awayActive: InMatchPlayer[];
  private homeBench: InMatchPlayer[];
  private awayBench: InMatchPlayer[];
  private substitutedOutIds: Set<string>;
  private homeMaxSubs: number;
  private awayMaxSubs: number;
  private homeSubsRemaining: number;
  private awaySubsRemaining: number;
  private homeMaxWindows: number;
  private awayMaxWindows: number;
  private homeWindowsUsed: number;
  private awayWindowsUsed: number;
  private stats: MatchStats;
  private events: DetailedMatchEvent[];
  private eventSeq: number;
  private trackers: Map<string, PerformanceTracker>;
  private regularTimeHomeScore: number;
  private regularTimeAwayScore: number;
  private extraTimePlayed: boolean;
  private extraTimeHomeScore?: number;
  private extraTimeAwayScore?: number;
  private penaltyShootoutPlayed: boolean;
  private penaltyHomeScore?: number;
  private penaltyAwayScore?: number;
  private penaltyAttempts?: MatchPenaltyAttempt[];
  private winnerClubId?: string;
  private startedAt: string;
  private completedAt?: string;
  private tacticalLog: TacticalLogEntry[];
  private aiAdaptedBoundaries: Set<number>;

  private constructor(data: SerializedInteractiveMatchSession) {
    this.seed = data.seed;
    this.prng = DeterministicPRNG.fromState(data.prngState);
    this.phaseEngine = new MatchPhaseEngine(data.phase);
    this.careerId = data.careerId;
    this.fixtureId = data.fixtureId;
    this.rules = { ...data.rules };
    this.minute = data.minute;
    this.addedMinute = data.addedMinute;
    this.firstHalfAddedTime = data.firstHalfAddedTime;
    this.secondHalfAddedTime = data.secondHalfAddedTime;
    this.etFirstHalfAddedTime = data.etFirstHalfAddedTime;
    this.etSecondHalfAddedTime = data.etSecondHalfAddedTime;
    this.currentAddedTick = data.currentAddedTick;
    this.homeLineup = data.homeLineup;
    this.awayLineup = data.awayLineup;
    this.homeTactics = { ...data.homeTactics };
    this.awayTactics = { ...data.awayTactics };
    this.homeActive = data.homeActive.map(p => ({ ...p }));
    this.awayActive = data.awayActive.map(p => ({ ...p }));
    this.homeBench = data.homeBench.map(p => ({ ...p }));
    this.awayBench = data.awayBench.map(p => ({ ...p }));
    this.substitutedOutIds = new Set(data.substitutedOutIds);
    this.homeMaxSubs = data.homeMaxSubs;
    this.awayMaxSubs = data.awayMaxSubs;
    this.homeSubsRemaining = data.homeSubsRemaining;
    this.awaySubsRemaining = data.awaySubsRemaining;
    this.homeMaxWindows = data.homeMaxWindows;
    this.awayMaxWindows = data.awayMaxWindows;
    this.homeWindowsUsed = data.homeWindowsUsed;
    this.awayWindowsUsed = data.awayWindowsUsed;
    this.stats = { ...data.stats };
    this.events = [...data.events];
    this.eventSeq = data.eventSeq;
    this.trackers = new Map(data.trackers.map(([k, v]) => [k, { ...v }]));
    this.regularTimeHomeScore = data.regularTimeHomeScore;
    this.regularTimeAwayScore = data.regularTimeAwayScore;
    this.extraTimePlayed = data.extraTimePlayed;
    this.extraTimeHomeScore = data.extraTimeHomeScore;
    this.extraTimeAwayScore = data.extraTimeAwayScore;
    this.penaltyShootoutPlayed = data.penaltyShootoutPlayed;
    this.penaltyHomeScore = data.penaltyHomeScore;
    this.penaltyAwayScore = data.penaltyAwayScore;
    this.penaltyAttempts = data.penaltyAttempts ? [...data.penaltyAttempts] : undefined;
    this.winnerClubId = data.winnerClubId;
    this.startedAt = data.startedAt;
    this.completedAt = data.completedAt;
    this.tacticalLog = [...data.tacticalLog];
    this.aiAdaptedBoundaries = new Set(data.aiAdaptedBoundaries);
  }

  public static create(
    home: TeamLineup,
    away: TeamLineup,
    config: MatchSimulationConfig
  ): InteractiveMatchSession {
    const prng = new DeterministicPRNG(config.seed);
    const rules: MatchCompetitionRules = {
      competitionId: config.competitionId || 'GB1',
      season: config.season || '2024/2025',
      isKnockout: config.rules?.isKnockout ?? false,
      allowExtraTime: config.rules?.allowExtraTime ?? config.allowExtraTime ?? false,
      allowPenalties: config.rules?.allowPenalties ?? config.allowPenalties ?? false,
      maxSubstitutesBench: config.rules?.maxSubstitutesBench ?? 9,
      maxSubstitutionsRegular: config.rules?.maxSubstitutionsRegular ?? 5,
      maxStoppageWindowsRegular: config.rules?.maxStoppageWindowsRegular ?? 3,
      extraTimeAdditionalSub: config.rules?.extraTimeAdditionalSub ?? true,
      extraTimeAdditionalWindow: config.rules?.extraTimeAdditionalWindow ?? true,
      concussionSubsAllowed: config.rules?.concussionSubsAllowed ?? 0,
    };

    const trackers = new Map<string, PerformanceTracker>();
    const initPlayer = (player: SimPlayer, clubId: string, isStarter: boolean): InMatchPlayer => {
      const mp: InMatchPlayer = {
        ...player,
        condition: player.condition || 100,
        yellowCards: 0,
        isSentOff: false,
        isOnField: isStarter,
        activePosition: (clubId === home.clubId ? home.assignedPositions?.[player.id] : away.assignedPositions?.[player.id]) ?? player.primaryPosition,
      };
      trackers.set(player.id, {
        player: { ...player },
        clubId,
        isStarter,
        conditionStart: mp.condition,
        conditionEnd: mp.condition,
        goals: 0,
        assists: 0,
        shots: 0,
        shotsOnTarget: 0,
        keyPasses: 0,
        passesAttempted: 0,
        passesCompleted: 0,
        tackles: 0,
        interceptions: 0,
        clearances: 0,
        saves: 0,
        foulsCommitted: 0,
        foulsSuffered: 0,
        yellowCards: 0,
        redCards: 0,
        offsides: 0,
      });
      return mp;
    };

    const homeActive = home.starters.map(p => initPlayer(p, home.clubId, true));
    const awayActive = away.starters.map(p => initPlayer(p, away.clubId, true));
    const homeBench = home.substitutes.slice(0, rules.maxSubstitutesBench).map(p => initPlayer(p, home.clubId, false));
    const awayBench = away.substitutes.slice(0, rules.maxSubstitutesBench).map(p => initPlayer(p, away.clubId, false));

    const firstHalfAddedTime = prng.nextInt(1, 3);

    const session = new InteractiveMatchSession({
      schemaVersion: INTERACTIVE_SESSION_SCHEMA_VERSION,
      engineVersion: INTERACTIVE_SESSION_ENGINE_VERSION,
      seed: config.seed,
      prngState: prng.getState(),
      careerId: config.careerId || 'career-active',
      fixtureId: config.fixtureId || 'fixture-active',
      rules,
      phase: 'FIRST_HALF',
      minute: 0,
      addedMinute: undefined,
      firstHalfAddedTime,
      secondHalfAddedTime: 3,
      etFirstHalfAddedTime: 1,
      etSecondHalfAddedTime: 1,
      currentAddedTick: 0,
      homeLineup: { ...home, starters: home.starters.map(p => ({ ...p })), substitutes: home.substitutes.map(p => ({ ...p })) },
      awayLineup: { ...away, starters: away.starters.map(p => ({ ...p })), substitutes: away.substitutes.map(p => ({ ...p })) },
      homeTactics: { ...home.tactics },
      awayTactics: { ...away.tactics },
      homeActive,
      awayActive,
      homeBench,
      awayBench,
      substitutedOutIds: [],
      homeMaxSubs: rules.maxSubstitutionsRegular,
      awayMaxSubs: rules.maxSubstitutionsRegular,
      homeSubsRemaining: rules.maxSubstitutionsRegular,
      awaySubsRemaining: rules.maxSubstitutionsRegular,
      homeMaxWindows: rules.maxStoppageWindowsRegular,
      awayMaxWindows: rules.maxStoppageWindowsRegular,
      homeWindowsUsed: 0,
      awayWindowsUsed: 0,
      stats: {
        homeScore: 0,
        awayScore: 0,
        homeXG: 0,
        awayXG: 0,
        homeShots: 0,
        awayShots: 0,
        homeShotsOnTarget: 0,
        awayShotsOnTarget: 0,
        homePossessionPct: 50,
        awayPossessionPct: 50,
        homePassesCompleted: 0,
        awayPassesCompleted: 0,
        homeFouls: 0,
        awayFouls: 0,
        homeYellowCards: 0,
        awayYellowCards: 0,
        homeRedCards: 0,
        awayRedCards: 0,
      },
      events: [],
      eventSeq: 0,
      trackers: Array.from(trackers.entries()),
      regularTimeHomeScore: 0,
      regularTimeAwayScore: 0,
      extraTimePlayed: false,
      penaltyShootoutPlayed: false,
      startedAt: new Date().toISOString(),
      tacticalLog: [],
      aiAdaptedBoundaries: [],
    });

    session.addEvent(1, 0, 'KICK_OFF', home.clubId, home.clubName, {
      detail: `Kick-off! Match underway between ${home.clubName} and ${away.clubName}`,
    });

    return session;
  }

  public get currentPhase(): MatchPhase {
    return this.phaseEngine.currentPhase;
  }

  public get currentMinute(): number {
    return this.minute;
  }

  public get isPausedAtBreak(): boolean {
    const p = this.phaseEngine.currentPhase;
    return p === 'HALF_TIME' || p === 'FULL_TIME_PENDING_EXTRA_TIME' || p === 'EXTRA_TIME_HALF_TIME';
  }

  private addEvent(
    minute: number,
    second: number,
    type: MatchEventType,
    teamId: string,
    teamName: string,
    options?: {
      addedMinute?: number;
      primaryPlayerId?: string;
      primaryPlayerName?: string;
      secondaryPlayerId?: string;
      secondaryPlayerName?: string;
      detail?: string;
      xG?: number;
    }
  ): DetailedMatchEvent {
    this.eventSeq++;
    const ev: DetailedMatchEvent = {
      id: `ev-${this.eventSeq}`,
      sequenceNumber: this.eventSeq,
      minute,
      addedMinute: options?.addedMinute,
      second,
      phase: this.phaseEngine.currentPhase,
      type,
      teamId,
      teamName,
      primaryPlayerId: options?.primaryPlayerId,
      primaryPlayerName: options?.primaryPlayerName,
      secondaryPlayerId: options?.secondaryPlayerId,
      secondaryPlayerName: options?.secondaryPlayerName,
      detail: options?.detail,
      xG: options?.xG,
      scoreHome: this.stats.homeScore,
      scoreAway: this.stats.awayScore,
    };
    this.events.push(ev);
    return ev;
  }

  public applyTacticalChange(clubId: string, adjustment: Partial<TacticalSetup>): void {
    const phase = this.phaseEngine.currentPhase;
    if (phase === 'COMPLETED' || phase === 'ABANDONED' || phase === 'PENALTY_SHOOTOUT') {
      throw new Error(`InvalidPhaseForTactics: Cannot change tactics in phase "${phase}".`);
    }

    const isHome = clubId === this.homeLineup.clubId;
    const isAway = clubId === this.awayLineup.clubId;
    if (!isHome && !isAway) {
      throw new Error(`UnauthorizedClub: Club "${clubId}" is not participating in this match.`);
    }

    const target = isHome ? this.homeTactics : this.awayTactics;
    const clubName = isHome ? this.homeLineup.clubName : this.awayLineup.clubName;

    Object.assign(target, adjustment);
    this.tacticalLog.push({
      minute: Math.max(1, this.minute),
      phase,
      clubId,
      adjustment: { ...adjustment },
    });

    const summaryParts: string[] = [];
    if (adjustment.formation) summaryParts.push(`Formation -> ${adjustment.formation}`);
    if (adjustment.mentality) summaryParts.push(`Mentality -> ${adjustment.mentality}`);
    if (adjustment.pressingIntensity) summaryParts.push(`Pressing -> ${adjustment.pressingIntensity}`);
    if (adjustment.tempo) summaryParts.push(`Tempo -> ${adjustment.tempo}`);
    if (adjustment.defensiveLine) summaryParts.push(`Line -> ${adjustment.defensiveLine}`);

    this.addEvent(Math.max(1, this.minute), 0, 'TACTICAL_CHANGE', clubId, clubName, {
      addedMinute: this.addedMinute,
      detail: `Tactical change (${clubName}): ${summaryParts.join(', ') || 'Instructions updated'}`,
    });
  }

  public applyGroupedSubstitutions(
    clubId: string,
    substitutions: GroupedSubstitutionItem[]
  ): { appliedCount: number } {
    const phase = this.phaseEngine.currentPhase;
    if (phase === 'COMPLETED' || phase === 'ABANDONED' || phase === 'PENALTY_SHOOTOUT') {
      throw new Error(`InvalidPhaseForSubstitution: Cannot substitute in phase "${phase}".`);
    }

    if (!Array.isArray(substitutions) || substitutions.length === 0) {
      throw new Error('InvalidSubstitutionRequest: At least one substitution must be provided.');
    }

    const isHome = clubId === this.homeLineup.clubId;
    const isAway = clubId === this.awayLineup.clubId;
    if (!isHome && !isAway) {
      throw new Error(`UnauthorizedClub: Club "${clubId}" is not participating in this match.`);
    }

    const active = isHome ? this.homeActive : this.awayActive;
    const bench = isHome ? this.homeBench : this.awayBench;
    const clubName = isHome ? this.homeLineup.clubName : this.awayLineup.clubName;
    const subsRemaining = isHome ? this.homeSubsRemaining : this.awaySubsRemaining;
    const windowsUsed = isHome ? this.homeWindowsUsed : this.awayWindowsUsed;
    const maxWindows = isHome ? this.homeMaxWindows : this.awayMaxWindows;

    const isBreak = phase === 'HALF_TIME' || phase === 'FULL_TIME_PENDING_EXTRA_TIME' || phase === 'EXTRA_TIME_HALF_TIME';

    if (substitutions.length > subsRemaining) {
      throw new Error(`SubstitutionLimitExceeded: Requested ${substitutions.length} substitution(s), only ${subsRemaining} remaining.`);
    }

    if (!isBreak && windowsUsed >= maxWindows) {
      throw new Error(`StoppageWindowLimitExceeded: All ${maxWindows} in-play substitution opportunities have been used.`);
    }

    // Atomic pre-validation before mutating any state
    const outIds = new Set<string>();
    const inIds = new Set<string>();
    for (const item of substitutions) {
      if (outIds.has(item.playerOutId)) {
        throw new Error(`DuplicateSubstitutionOut: Player "${item.playerOutId}" specified multiple times.`);
      }
      if (inIds.has(item.playerInId)) {
        throw new Error(`DuplicateSubstitutionIn: Substitute "${item.playerInId}" specified multiple times.`);
      }
      if (this.substitutedOutIds.has(item.playerInId)) {
        throw new Error(`IllegalReEntry: Player "${item.playerInId}" was already substituted off and cannot re-enter.`);
      }
      const outPlayer = active.find(p => p.id === item.playerOutId && p.isOnField && !p.isSentOff);
      if (!outPlayer) {
        throw new Error(`InvalidPlayerOut: Player "${item.playerOutId}" is not an eligible active player on the pitch.`);
      }
      const inPlayer = bench.find(p => p.id === item.playerInId && !p.isOnField);
      if (!inPlayer) {
        throw new Error(`InvalidPlayerIn: Player "${item.playerInId}" is not available on the substitutes bench.`);
      }
      outIds.add(item.playerOutId);
      inIds.add(item.playerInId);
    }

    // Ensure goalkeeper integrity (cannot leave team without a GK if removing a GK unless another GK enters)
    const remainingGks = active.filter(p => p.isOnField && !p.isSentOff && p.primaryPosition === 'GK' && !outIds.has(p.id));
    const enteringGks = bench.filter(p => inIds.has(p.id) && p.primaryPosition === 'GK');
    const hadGkOnField = active.some(p => p.isOnField && !p.isSentOff && p.primaryPosition === 'GK');
    if (hadGkOnField && remainingGks.length === 0 && enteringGks.length === 0) {
      throw new Error('GoalkeeperRequired: Cannot substitute off the goalkeeper without bringing on a replacement goalkeeper.');
    }

    // Execute all substitutions in this stoppage
    for (const item of substitutions) {
      const ok = executePlayerSubstitution(
        active,
        bench,
        item.playerOutId,
        item.playerInId,
        Math.max(1, this.minute),
        this.addedMinute,
        clubId,
        clubName,
        this.addEvent.bind(this),
        this.trackers
      );
      if (!ok) {
        throw new Error(`SubstitutionExecutionFailed: Unable to substitute "${item.playerOutId}" -> "${item.playerInId}".`);
      }
      this.substitutedOutIds.add(item.playerOutId);
      if (item.assignedPosition) {
        const entered = active.find(p => p.id === item.playerInId);
        if (entered) entered.activePosition = item.assignedPosition;
      }
    }

    if (isHome) {
      this.homeSubsRemaining -= substitutions.length;
      if (!isBreak) this.homeWindowsUsed += 1;
    } else {
      this.awaySubsRemaining -= substitutions.length;
      if (!isBreak) this.awayWindowsUsed += 1;
    }

    return { appliedCount: substitutions.length };
  }

  public continueFromBreak(): void {
    const phase = this.phaseEngine.currentPhase;
    if (phase === 'HALF_TIME') {
      this.phaseEngine.transitionTo('SECOND_HALF');
      this.minute = 45;
      this.addedMinute = undefined;
      this.currentAddedTick = 0;
      this.addEvent(46, 0, 'KICK_OFF', this.awayLineup.clubId, this.awayLineup.clubName, {
        detail: 'Second half kick-off',
      });
      return;
    }

    if (phase === 'FULL_TIME_PENDING_EXTRA_TIME') {
      this.extraTimePlayed = true;
      if (this.rules.extraTimeAdditionalSub) {
        this.homeSubsRemaining += 1;
        this.awaySubsRemaining += 1;
        this.homeMaxSubs += 1;
        this.awayMaxSubs += 1;
      }
      if (this.rules.extraTimeAdditionalWindow) {
        this.homeMaxWindows += 1;
        this.awayMaxWindows += 1;
      }
      this.phaseEngine.transitionTo('EXTRA_TIME_FIRST_HALF');
      this.minute = 90;
      this.addedMinute = undefined;
      this.currentAddedTick = 0;
      this.addEvent(91, 0, 'EXTRA_TIME_START', this.homeLineup.clubId, this.homeLineup.clubName, {
        detail: 'Extra time is underway!',
      });
      return;
    }

    if (phase === 'EXTRA_TIME_HALF_TIME') {
      this.phaseEngine.transitionTo('EXTRA_TIME_SECOND_HALF');
      this.minute = 105;
      this.addedMinute = undefined;
      this.currentAddedTick = 0;
      return;
    }

    throw new Error(`InvalidContinuePhase: Cannot continue from break in phase "${phase}".`);
  }

  public advanceMinutes(count: number, aiCallbacks?: AIInMatchCallbacks): {
    newEvents: DetailedMatchEvent[];
    snapshot: InteractiveMatchSnapshot;
  } {
    if (count < 1 || count > 30) {
      throw new Error(`InvalidAdvanceCount: Advance count must be between 1 and 30 (received ${count}).`);
    }
    if (this.isPausedAtBreak) {
      throw new Error(`SessionPausedAtBreak: Match is paused at ${this.phaseEngine.currentPhase}. Call continueFromBreak() first.`);
    }
    if (this.phaseEngine.currentPhase === 'COMPLETED' || this.phaseEngine.currentPhase === 'ABANDONED') {
      throw new Error(`MatchAlreadyEnded: Match is already in phase "${this.phaseEngine.currentPhase}".`);
    }

    const startEventCount = this.events.length;

    for (let step = 0; step < count; step++) {
      const curPhase: MatchPhase = this.currentPhase;
      if (this.isPausedAtBreak || curPhase === 'COMPLETED' || curPhase === 'ABANDONED') {
        break;
      }
      this.advanceSingleTick(aiCallbacks);
    }

    return {
      newEvents: this.events.slice(startEventCount),
      snapshot: this.getSnapshot(),
    };
  }

  public skipToHalfTime(aiCallbacks?: AIInMatchCallbacks): {
    newEvents: DetailedMatchEvent[];
    snapshot: InteractiveMatchSnapshot;
  } {
    const startEventCount = this.events.length;
    let safety = 0;
    while (
      this.phaseEngine.currentPhase === 'FIRST_HALF' &&
      safety < 60
    ) {
      this.advanceSingleTick(aiCallbacks);
      safety++;
    }
    return {
      newEvents: this.events.slice(startEventCount),
      snapshot: this.getSnapshot(),
    };
  }

  public completeToFullTime(aiCallbacks?: AIInMatchCallbacks): DetailedMatchResult {
    let safety = 0;
    while (
      this.phaseEngine.currentPhase !== 'COMPLETED' &&
      this.phaseEngine.currentPhase !== 'ABANDONED' &&
      safety < 200
    ) {
      if (this.isPausedAtBreak) {
        this.continueFromBreak();
      } else {
        this.advanceSingleTick(aiCallbacks);
      }
      safety++;
    }
    return this.toDetailedMatchResult();
  }

  private advanceSingleTick(aiCallbacks?: AIInMatchCallbacks): void {
    const phase = this.phaseEngine.currentPhase;

    if (phase === 'FIRST_HALF') {
      if (this.minute < 45) {
        this.minute += 1;
        this.addedMinute = undefined;
        this.runMinuteAndAI(this.minute, undefined, false, aiCallbacks);
      } else if (this.currentAddedTick < this.firstHalfAddedTime) {
        this.currentAddedTick += 1;
        this.addedMinute = this.currentAddedTick;
        this.runMinuteAndAI(45, this.addedMinute, false, aiCallbacks);
      }

      // Check if first half just finished
      if (this.minute === 45 && this.currentAddedTick >= this.firstHalfAddedTime) {
        this.addedMinute = undefined;
        this.currentAddedTick = 0;
        this.phaseEngine.transitionTo('HALF_TIME');
        this.addEvent(45, 0, 'HALF_TIME', this.homeLineup.clubId, this.homeLineup.clubName, {
          addedMinute: this.firstHalfAddedTime,
          detail: `Half-time: ${this.homeLineup.clubName} ${this.stats.homeScore} - ${this.stats.awayScore} ${this.awayLineup.clubName}`,
        });
        this.runDeterministicAIAdaptation(45, aiCallbacks);
        // Compute second half added time deterministically
        const cardsGoals = this.stats.homeYellowCards + this.stats.awayYellowCards + this.stats.homeScore + this.stats.awayScore;
        if (cardsGoals > 5) this.secondHalfAddedTime = 5;
        else if (cardsGoals > 2) this.secondHalfAddedTime = 4;
        else this.secondHalfAddedTime = this.prng.nextInt(2, 3);
      }
      return;
    }

    if (phase === 'SECOND_HALF') {
      if (this.minute < 90) {
        this.minute += 1;
        this.addedMinute = undefined;
        this.runMinuteAndAI(this.minute, undefined, false, aiCallbacks);
      } else if (this.currentAddedTick < this.secondHalfAddedTime) {
        this.currentAddedTick += 1;
        this.addedMinute = this.currentAddedTick;
        this.runMinuteAndAI(90, this.addedMinute, false, aiCallbacks);
      }

      if (this.minute === 90 && this.currentAddedTick >= this.secondHalfAddedTime) {
        this.addedMinute = undefined;
        this.currentAddedTick = 0;
        this.regularTimeHomeScore = this.stats.homeScore;
        this.regularTimeAwayScore = this.stats.awayScore;

        const isDraw = this.stats.homeScore === this.stats.awayScore;
        if (this.rules.isKnockout && isDraw && this.rules.allowExtraTime) {
          this.phaseEngine.transitionTo('FULL_TIME_PENDING_EXTRA_TIME');
          this.addEvent(90, 0, 'FULL_TIME', this.homeLineup.clubId, this.homeLineup.clubName, {
            addedMinute: this.secondHalfAddedTime,
            detail: `End of normal time: ${this.stats.homeScore} - ${this.stats.awayScore}. Extra time required!`,
          });
        } else {
          this.addEvent(90, 0, 'FULL_TIME', this.homeLineup.clubId, this.homeLineup.clubName, {
            addedMinute: this.secondHalfAddedTime,
            detail: `Full-time: ${this.homeLineup.clubName} ${this.stats.homeScore} - ${this.stats.awayScore} ${this.awayLineup.clubName}`,
          });
          if (this.stats.homeScore !== this.stats.awayScore) {
            this.winnerClubId = this.stats.homeScore > this.stats.awayScore ? this.homeLineup.clubId : this.awayLineup.clubId;
          }
          this.finalizeMatchCompletion();
        }
      }
      return;
    }

    if (phase === 'EXTRA_TIME_FIRST_HALF') {
      if (this.minute < 105) {
        this.minute += 1;
        this.runMinuteAndAI(this.minute, undefined, true, aiCallbacks);
      }
      if (this.minute >= 105) {
        this.phaseEngine.transitionTo('EXTRA_TIME_HALF_TIME');
        this.addEvent(105, 0, 'EXTRA_TIME_HALF_TIME', this.homeLineup.clubId, this.homeLineup.clubName, {
          detail: `Extra time half-time: ${this.stats.homeScore} - ${this.stats.awayScore}`,
        });
      }
      return;
    }

    if (phase === 'EXTRA_TIME_SECOND_HALF') {
      if (this.minute < 120) {
        this.minute += 1;
        this.runMinuteAndAI(this.minute, undefined, true, aiCallbacks);
      }
      if (this.minute >= 120) {
        this.extraTimeHomeScore = this.stats.homeScore;
        this.extraTimeAwayScore = this.stats.awayScore;
        this.addEvent(120, 0, 'EXTRA_TIME_END', this.homeLineup.clubId, this.homeLineup.clubName, {
          detail: `End of extra time: ${this.stats.homeScore} - ${this.stats.awayScore}`,
        });

        if (this.stats.homeScore === this.stats.awayScore && this.rules.allowPenalties) {
          this.phaseEngine.transitionTo('PENALTY_SHOOTOUT');
          this.penaltyShootoutPlayed = true;
          this.addEvent(120, 0, 'PENALTY_SHOOTOUT_START', this.homeLineup.clubId, this.homeLineup.clubName, {
            detail: `Match tied after extra time. Proceeding to penalty shootout!`,
          });
          const shootout = PenaltyShootoutEngine.simulate(
            { ...this.homeLineup, starters: this.homeActive.filter(p => p.isOnField && !p.isSentOff) },
            { ...this.awayLineup, starters: this.awayActive.filter(p => p.isOnField && !p.isSentOff) },
            this.prng
          );
          this.penaltyHomeScore = shootout.homeScore;
          this.penaltyAwayScore = shootout.awayScore;
          this.penaltyAttempts = shootout.attempts;
          this.winnerClubId = shootout.winnerClubId;
          for (const att of shootout.attempts) {
            this.addEvent(120, att.attemptNumber, att.isScored ? 'PENALTY_SCORED' : 'PENALTY_MISSED', att.teamId, att.teamName, {
              primaryPlayerId: att.shooterId,
              primaryPlayerName: att.shooterName,
              secondaryPlayerId: att.gkId,
              secondaryPlayerName: att.gkName,
              detail: att.isScored
                ? `Penalty scored by ${att.shooterName}! (${att.teamName})`
                : `Penalty saved/missed by ${att.shooterName}!`,
            });
          }
        } else if (this.stats.homeScore !== this.stats.awayScore) {
          this.winnerClubId = this.stats.homeScore > this.stats.awayScore ? this.homeLineup.clubId : this.awayLineup.clubId;
        }

        this.finalizeMatchCompletion();
      }
    }
  }

  private runMinuteAndAI(
    minute: number,
    addedMinute: number | undefined,
    isExtraTime: boolean,
    aiCallbacks?: AIInMatchCallbacks
  ): void {
    const noopSub = () => ({ shouldSubstitute: false });
    const config: MatchSimulationConfig = {
      seed: this.seed,
      careerId: this.careerId,
      fixtureId: this.fixtureId,
      competitionId: this.rules.competitionId,
      season: this.rules.season,
      rules: this.rules,
      homeSubDecider: aiCallbacks?.homeSubDecider ?? noopSub,
      awaySubDecider: aiCallbacks?.awaySubDecider ?? noopSub,
    };

    const subState = {
      getHomeSubs: () => this.homeSubsRemaining,
      setHomeSubs: (v: number) => { this.homeSubsRemaining = v; },
      getAwaySubs: () => this.awaySubsRemaining,
      setAwaySubs: (v: number) => { this.awaySubsRemaining = v; },
      homeWindowsUsed: this.homeWindowsUsed,
      awayWindowsUsed: this.awayWindowsUsed,
      baseMaxSubs: this.homeMaxSubs,
      maxWindows: this.homeMaxWindows,
      isExtraTime,
    };

    simulateMatchMinute(
      minute,
      addedMinute,
      this.homeLineup,
      this.awayLineup,
      this.homeTactics,
      this.awayTactics,
      this.homeActive,
      this.awayActive,
      this.homeBench,
      this.awayBench,
      this.stats,
      this.events,
      this.addEvent.bind(this),
      this.trackers,
      this.prng,
      config,
      subState
    );

    this.homeWindowsUsed = subState.homeWindowsUsed;
    this.awayWindowsUsed = subState.awayWindowsUsed;

    // Live possession update
    const pos = computePossessionSplit(this.homeActive, this.awayActive, this.homeTactics, this.awayTactics);
    this.stats.homePossessionPct = pos.homePossessionPct;
    this.stats.awayPossessionPct = pos.awayPossessionPct;

    // Deterministic AI tactical adaptation at fixed boundaries (30', 60', 75')
    if (!addedMinute && (minute === 30 || minute === 60 || minute === 75)) {
      this.runDeterministicAIAdaptation(minute, aiCallbacks);
    }

    // IFAB Law 3 minimum active player check (< 7 active players -> abandoned)
    const homeCount = this.homeActive.filter(p => p.isOnField && !p.isSentOff).length;
    const awayCount = this.awayActive.filter(p => p.isOnField && !p.isSentOff).length;
    if (homeCount < 7 || awayCount < 7) {
      this.phaseEngine.transitionTo('ABANDONED');
      this.addEvent(minute, 0, 'MATCH_ABANDONED', homeCount < 7 ? this.homeLineup.clubId : this.awayLineup.clubId, homeCount < 7 ? this.homeLineup.clubName : this.awayLineup.clubName, {
        addedMinute,
        detail: `Match abandoned: fewer than 7 active players remaining on the pitch (IFAB Law 3).`,
      });
      this.completedAt = new Date().toISOString();
    }
  }

  private runDeterministicAIAdaptation(boundaryMinute: number, aiCallbacks?: AIInMatchCallbacks): void {
    if (this.aiAdaptedBoundaries.has(boundaryMinute)) return;
    this.aiAdaptedBoundaries.add(boundaryMinute);

    if (aiCallbacks?.homeTacticsAdapter) {
      const res = aiCallbacks.homeTacticsAdapter(this.buildManagerSnapshot(true, boundaryMinute), this.awayTactics);
      if (res.tacticalAdjustment) {
        Object.assign(this.homeTactics, res.tacticalAdjustment);
        this.addEvent(boundaryMinute, 0, 'TACTICAL_CHANGE', this.homeLineup.clubId, this.homeLineup.clubName, {
          detail: `${this.homeLineup.clubName}: ${res.reason || 'Tactical adjustment'}`,
        });
      }
    }

    if (aiCallbacks?.awayTacticsAdapter) {
      const res = aiCallbacks.awayTacticsAdapter(this.buildManagerSnapshot(false, boundaryMinute), this.homeTactics);
      if (res.tacticalAdjustment) {
        Object.assign(this.awayTactics, res.tacticalAdjustment);
        this.addEvent(boundaryMinute, 0, 'TACTICAL_CHANGE', this.awayLineup.clubId, this.awayLineup.clubName, {
          detail: `${this.awayLineup.clubName}: ${res.reason || 'Tactical adjustment'}`,
        });
      }
    }
  }

  private buildManagerSnapshot(isHome: boolean, minute: number): MatchStateSnapshot {
    return {
      minute,
      isHome,
      scoreFor: isHome ? this.stats.homeScore : this.stats.awayScore,
      scoreAgainst: isHome ? this.stats.awayScore : this.stats.homeScore,
      isExtraTime: this.extraTimePlayed,
      activePlayers: isHome ? this.homeActive : this.awayActive,
      benchPlayers: isHome ? this.homeBench : this.awayBench,
      sentOffPlayerIds: (isHome ? this.homeActive : this.awayActive).filter(p => p.isSentOff).map(p => p.id),
      subsUsed: (isHome ? this.homeMaxSubs - this.homeSubsRemaining : this.awayMaxSubs - this.awaySubsRemaining),
      maxSubs: isHome ? this.homeMaxSubs : this.awayMaxSubs,
      stoppageWindowsUsed: isHome ? this.homeWindowsUsed : this.awayWindowsUsed,
      maxStoppageWindows: isHome ? this.homeMaxWindows : this.awayMaxWindows,
      currentTactics: isHome ? this.homeTactics : this.awayTactics,
    };
  }

  private finalizeMatchCompletion(): void {
    this.phaseEngine.transitionTo('COMPLETED');

    const pos = computePossessionSplit(this.homeActive, this.awayActive, this.homeTactics, this.awayTactics);
    this.stats.homePossessionPct = pos.homePossessionPct;
    this.stats.awayPossessionPct = pos.awayPossessionPct;

    const totalMinutesSimulated = this.extraTimePlayed ? 120 : 90;
    const basePassCount = Math.round(this.prng.nextInt(780, 920) * (totalMinutesSimulated / 90));
    const homePassCompPct = this.homeTactics.passingStyle === 'SHORT' ? 0.86 : 0.83;
    const awayPassCompPct = this.awayTactics.passingStyle === 'SHORT' ? 0.84 : 0.81;

    this.stats.homePassesCompleted = Math.round(basePassCount * (this.stats.homePossessionPct / 100) * homePassCompPct);
    this.stats.awayPassesCompleted = Math.round(basePassCount * (this.stats.awayPossessionPct / 100) * awayPassCompPct);

    distributePlayerPasses(this.homeActive, this.stats.homePassesCompleted, Math.round(basePassCount * (this.stats.homePossessionPct / 100)), this.trackers, this.prng);
    distributePlayerPasses(this.awayActive, this.stats.awayPassesCompleted, Math.round(basePassCount * (this.stats.awayPossessionPct / 100)), this.trackers, this.prng);

    const allPlayers = [...this.homeActive, ...this.awayActive, ...this.homeBench, ...this.awayBench];
    for (const p of allPlayers) {
      const t = this.trackers.get(p.id);
      if (t) t.conditionEnd = Math.round(p.condition);
    }

    this.completedAt = new Date().toISOString();
  }

  public toDetailedMatchResult(): DetailedMatchResult {
    if (this.phaseEngine.currentPhase !== 'COMPLETED' && this.phaseEngine.currentPhase !== 'ABANDONED') {
      throw new Error(`MatchNotCompleted: Cannot generate DetailedMatchResult in phase "${this.phaseEngine.currentPhase}".`);
    }

    const totalMinutesSimulated = this.extraTimePlayed ? 120 : 90;
    const playerPerformances = PlayerPerformanceEngine.calculatePerformances(
      this.trackers,
      this.events,
      totalMinutesSimulated,
      this.stats.homeScore,
      this.stats.awayScore,
      this.homeLineup.clubId,
      this.awayLineup.clubId
    );

    const motm = PlayerPerformanceEngine.determineManOfTheMatch(
      playerPerformances,
      this.homeLineup.clubId,
      this.homeLineup.clubName,
      this.awayLineup.clubId,
      this.awayLineup.clubName
    );

    const fingerprintParts = [
      this.homeLineup.clubId,
      this.homeLineup.starters.map(p => p.id).join(','),
      JSON.stringify(this.homeTactics),
      this.awayLineup.clubId,
      this.awayLineup.starters.map(p => p.id).join(','),
      JSON.stringify(this.awayTactics),
      this.seed.toString(),
      JSON.stringify(this.rules),
    ];
    const inputFingerprint = generateSimpleHash(fingerprintParts.join('|'));

    return {
      simulationId: `sim-${this.fixtureId}-${this.seed}`,
      careerId: this.careerId,
      fixtureId: this.fixtureId,
      competitionId: this.rules.competitionId,
      season: this.rules.season || '2024/2025',
      engineVersion: INTERACTIVE_SESSION_ENGINE_VERSION,
      seed: this.seed,
      inputFingerprint,
      status: this.currentPhase === 'ABANDONED' ? 'ABANDONED' : 'COMPLETED',
      homeClubId: this.homeLineup.clubId,
      homeClubName: this.homeLineup.clubName,
      awayClubId: this.awayLineup.clubId,
      awayClubName: this.awayLineup.clubName,
      homeScore: this.stats.homeScore,
      awayScore: this.stats.awayScore,
      regularTimeHomeScore: this.regularTimeHomeScore,
      regularTimeAwayScore: this.regularTimeAwayScore,
      extraTimePlayed: this.extraTimePlayed,
      extraTimeHomeScore: this.extraTimeHomeScore,
      extraTimeAwayScore: this.extraTimeAwayScore,
      penaltyShootoutPlayed: this.penaltyShootoutPlayed,
      penaltyHomeScore: this.penaltyHomeScore,
      penaltyAwayScore: this.penaltyAwayScore,
      penaltyAttempts: this.penaltyAttempts,
      winnerClubId: this.winnerClubId,
      stats: { ...this.stats },
      events: [...this.events],
      playerPerformances,
      manOfTheMatch: motm,
      startedAt: this.startedAt,
      completedAt: this.completedAt || new Date().toISOString(),
    };
  }

  public getSnapshot(): InteractiveMatchSnapshot {
    return {
      schemaVersion: INTERACTIVE_SESSION_SCHEMA_VERSION,
      engineVersion: INTERACTIVE_SESSION_ENGINE_VERSION,
      simulationId: `sim-${this.fixtureId}-${this.seed}`,
      careerId: this.careerId,
      fixtureId: this.fixtureId,
      competitionId: this.rules.competitionId,
      season: this.rules.season || '2024/2025',
      phase: this.phaseEngine.currentPhase,
      minute: this.minute,
      addedMinute: this.addedMinute,
      isPausedAtBreak: this.isPausedAtBreak,
      homeClub: {
        id: this.homeLineup.clubId,
        name: this.homeLineup.clubName,
        score: this.stats.homeScore,
        tactics: { ...this.homeTactics },
        activePlayers: this.homeActive.map(p => ({ ...p })),
        benchPlayers: this.homeBench.map(p => ({ ...p })),
        subsUsed: this.homeMaxSubs - this.homeSubsRemaining,
        maxSubs: this.homeMaxSubs,
        windowsUsed: this.homeWindowsUsed,
        maxWindows: this.homeMaxWindows,
      },
      awayClub: {
        id: this.awayLineup.clubId,
        name: this.awayLineup.clubName,
        score: this.stats.awayScore,
        tactics: { ...this.awayTactics },
        activePlayers: this.awayActive.map(p => ({ ...p })),
        benchPlayers: this.awayBench.map(p => ({ ...p })),
        subsUsed: this.awayMaxSubs - this.awaySubsRemaining,
        maxSubs: this.awayMaxSubs,
        windowsUsed: this.awayWindowsUsed,
        maxWindows: this.awayMaxWindows,
      },
      rules: { ...this.rules },
      stats: { ...this.stats },
      events: [...this.events],
      regularTimeHomeScore: this.regularTimeHomeScore,
      regularTimeAwayScore: this.regularTimeAwayScore,
      extraTimePlayed: this.extraTimePlayed,
      penaltyShootoutPlayed: this.penaltyShootoutPlayed,
      penaltyHomeScore: this.penaltyHomeScore,
      penaltyAwayScore: this.penaltyAwayScore,
      winnerClubId: this.winnerClubId,
    };
  }

  public serialize(): SerializedInteractiveMatchSession {
    return {
      schemaVersion: INTERACTIVE_SESSION_SCHEMA_VERSION,
      engineVersion: INTERACTIVE_SESSION_ENGINE_VERSION,
      seed: this.seed,
      prngState: this.prng.getState(),
      careerId: this.careerId,
      fixtureId: this.fixtureId,
      rules: { ...this.rules },
      phase: this.phaseEngine.currentPhase,
      minute: this.minute,
      addedMinute: this.addedMinute,
      firstHalfAddedTime: this.firstHalfAddedTime,
      secondHalfAddedTime: this.secondHalfAddedTime,
      etFirstHalfAddedTime: this.etFirstHalfAddedTime,
      etSecondHalfAddedTime: this.etSecondHalfAddedTime,
      currentAddedTick: this.currentAddedTick,
      homeLineup: this.homeLineup,
      awayLineup: this.awayLineup,
      homeTactics: { ...this.homeTactics },
      awayTactics: { ...this.awayTactics },
      homeActive: this.homeActive.map(p => ({ ...p })),
      awayActive: this.awayActive.map(p => ({ ...p })),
      homeBench: this.homeBench.map(p => ({ ...p })),
      awayBench: this.awayBench.map(p => ({ ...p })),
      substitutedOutIds: Array.from(this.substitutedOutIds),
      homeMaxSubs: this.homeMaxSubs,
      awayMaxSubs: this.awayMaxSubs,
      homeSubsRemaining: this.homeSubsRemaining,
      awaySubsRemaining: this.awaySubsRemaining,
      homeMaxWindows: this.homeMaxWindows,
      awayMaxWindows: this.awayMaxWindows,
      homeWindowsUsed: this.homeWindowsUsed,
      awayWindowsUsed: this.awayWindowsUsed,
      stats: { ...this.stats },
      events: [...this.events],
      eventSeq: this.eventSeq,
      trackers: Array.from(this.trackers.entries()),
      regularTimeHomeScore: this.regularTimeHomeScore,
      regularTimeAwayScore: this.regularTimeAwayScore,
      extraTimePlayed: this.extraTimePlayed,
      extraTimeHomeScore: this.extraTimeHomeScore,
      extraTimeAwayScore: this.extraTimeAwayScore,
      penaltyShootoutPlayed: this.penaltyShootoutPlayed,
      penaltyHomeScore: this.penaltyHomeScore,
      penaltyAwayScore: this.penaltyAwayScore,
      penaltyAttempts: this.penaltyAttempts,
      winnerClubId: this.winnerClubId,
      startedAt: this.startedAt,
      completedAt: this.completedAt,
      tacticalLog: [...this.tacticalLog],
      aiAdaptedBoundaries: Array.from(this.aiAdaptedBoundaries),
    };
  }

  public static deserialize(data: SerializedInteractiveMatchSession): InteractiveMatchSession {
    if (!data || data.schemaVersion !== INTERACTIVE_SESSION_SCHEMA_VERSION) {
      throw new Error(
        `IncompatibleSessionSchema: Expected schemaVersion ${INTERACTIVE_SESSION_SCHEMA_VERSION}, got ${data?.schemaVersion}.`
      );
    }
    return new InteractiveMatchSession(data);
  }
}
