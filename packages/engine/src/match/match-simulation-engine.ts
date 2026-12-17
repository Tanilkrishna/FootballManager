import {
  MatchStats,
  SimPlayer,
  TacticalSetup,
  TeamLineup,
} from '../types/index.js';
import { DeterministicPRNG } from '../simulation/prng.js';
import {
  DetailedMatchEvent,
  DetailedMatchResult,
  MatchCompetitionRules,
  MatchEventType,
  MatchPenaltyAttempt,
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
  checkHalftimeManagerSubstitutions,
  computePossessionSplit,
  distributePlayerPasses,
  generateSimpleHash,
} from './match-kernel.js';

export type { InMatchPlayer, MatchSimulationConfig };

export class MatchSimulationEngine {
  public static readonly VERSION = '1.0.0-matchsim';

  /**
   * Deterministically simulates a complete football match including clock, phases,
   * events, tactical effects, player performances, ratings, and extra time / penalties when configured.
   */
  public static simulate(
    home: TeamLineup,
    away: TeamLineup,
    config: MatchSimulationConfig
  ): DetailedMatchResult {
    const prng = new DeterministicPRNG(config.seed);
    const phaseEngine = new MatchPhaseEngine('PRE_MATCH');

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
    };

    const stats: MatchStats = {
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
    };

    const events: DetailedMatchEvent[] = [];
    let eventSeq = 0;

    const addEvent = (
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
    ): DetailedMatchEvent => {
      eventSeq++;
      const ev: DetailedMatchEvent = {
        id: `ev-${eventSeq}`,
        sequenceNumber: eventSeq,
        minute,
        addedMinute: options?.addedMinute,
        second,
        phase: phaseEngine.currentPhase,
        type,
        teamId,
        teamName,
        primaryPlayerId: options?.primaryPlayerId,
        primaryPlayerName: options?.primaryPlayerName,
        secondaryPlayerId: options?.secondaryPlayerId,
        secondaryPlayerName: options?.secondaryPlayerName,
        detail: options?.detail,
        xG: options?.xG,
        scoreHome: stats.homeScore,
        scoreAway: stats.awayScore,
      };
      events.push(ev);
      return ev;
    };

    // Trackers for player match performances
    const trackers = new Map<string, PerformanceTracker>();

    const initTracker = (player: SimPlayer, clubId: string, isStarter: boolean): InMatchPlayer => {
      const matchP: InMatchPlayer = {
        ...player,
        condition: player.condition || 100,
        yellowCards: 0,
        isSentOff: false,
        isOnField: isStarter,
        activePosition: (clubId === home.clubId ? home.assignedPositions?.[player.id] : away.assignedPositions?.[player.id]) ?? player.primaryPosition,
      };

      trackers.set(player.id, {
        player,
        clubId,
        isStarter,
        conditionStart: matchP.condition,
        conditionEnd: matchP.condition,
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

      return matchP;
    };

    const homeActive = home.starters.map(p => initTracker(p, home.clubId, true));
    const awayActive = away.starters.map(p => initTracker(p, away.clubId, true));
    const homeBench = home.substitutes.map(p => initTracker(p, home.clubId, false));
    const awayBench = away.substitutes.map(p => initTracker(p, away.clubId, false));

    const homeTactics: TacticalSetup = { ...home.tactics };
    const awayTactics: TacticalSetup = { ...away.tactics };

    let homeSubsRemaining = rules.maxSubstitutionsRegular;
    let awaySubsRemaining = rules.maxSubstitutionsRegular;
    let homeWindowsUsed = 0;
    let awayWindowsUsed = 0;

    const startedAt = new Date().toISOString();

    // 1. Kick-off First Half
    phaseEngine.transitionTo('FIRST_HALF');
    addEvent(1, 0, 'KICK_OFF', home.clubId, home.clubName, {
      detail: `Kick-off! Match underway between ${home.clubName} and ${away.clubName}`,
    });

    // Determine First Half Added Time (1-3 minutes)
    const firstHalfAddedTime = prng.nextInt(1, 3);

    // Simulate First Half: Minutes 1 to 45 + stoppage
    for (let minute = 1; minute <= 45; minute++) {
      simulateMatchMinute(
        minute,
        undefined,
        home,
        away,
        homeTactics,
        awayTactics,
        homeActive,
        awayActive,
        homeBench,
        awayBench,
        stats,
        events,
        addEvent,
        trackers,
        prng,
        config,
        {
          getHomeSubs: () => homeSubsRemaining,
          setHomeSubs: (v: number) => { homeSubsRemaining = v; },
          getAwaySubs: () => awaySubsRemaining,
          setAwaySubs: (v: number) => { awaySubsRemaining = v; },
          homeWindowsUsed,
          awayWindowsUsed,
          baseMaxSubs: rules.maxSubstitutionsRegular,
          isExtraTime: false,
        }
      );
    }

    // First Half Stoppage Time
    for (let added = 1; added <= firstHalfAddedTime; added++) {
      simulateMatchMinute(
        45,
        added,
        home,
        away,
        homeTactics,
        awayTactics,
        homeActive,
        awayActive,
        homeBench,
        awayBench,
        stats,
        events,
        addEvent,
        trackers,
        prng,
        config,
        {
          getHomeSubs: () => homeSubsRemaining,
          setHomeSubs: (v: number) => { homeSubsRemaining = v; },
          getAwaySubs: () => awaySubsRemaining,
          setAwaySubs: (v: number) => { awaySubsRemaining = v; },
          homeWindowsUsed,
          awayWindowsUsed,
          baseMaxSubs: rules.maxSubstitutionsRegular,
          isExtraTime: false,
        }
      );
    }

    // Halftime Break
    phaseEngine.transitionTo('HALF_TIME');
    addEvent(45, 0, 'HALF_TIME', home.clubId, home.clubName, {
      addedMinute: firstHalfAddedTime,
      detail: `Half-time: ${home.clubName} ${stats.homeScore} - ${stats.awayScore} ${away.clubName}`,
    });

    // Halftime manager substitutions (halftime changes do NOT consume a stoppage window)
    checkHalftimeManagerSubstitutions(
      home,
      away,
      homeTactics,
      awayTactics,
      homeActive,
      awayActive,
      homeBench,
      awayBench,
      stats,
      addEvent,
      trackers,
      prng,
      config,
      {
        getHomeSubs: () => homeSubsRemaining,
        setHomeSubs: (v: number) => { homeSubsRemaining = v; },
        getAwaySubs: () => awaySubsRemaining,
        setAwaySubs: (v: number) => { awaySubsRemaining = v; },
      }
    );

    // 2. Second Half
    phaseEngine.transitionTo('SECOND_HALF');
    addEvent(46, 0, 'KICK_OFF', away.clubId, away.clubName, {
      detail: `Second half kick-off`,
    });

    // Calculate Second Half Added Time (2 to 6 minutes, influenced by events)
    let secondHalfAddedTime = 3;
    const cardsInjuriesGoals = stats.homeYellowCards + stats.awayYellowCards + stats.homeScore + stats.awayScore;
    if (cardsInjuriesGoals > 5) secondHalfAddedTime = 5;
    else if (cardsInjuriesGoals > 2) secondHalfAddedTime = 4;
    else secondHalfAddedTime = prng.nextInt(2, 3);

    // Simulate Second Half: Minutes 46 to 90
    for (let minute = 46; minute <= 90; minute++) {
      simulateMatchMinute(
        minute,
        undefined,
        home,
        away,
        homeTactics,
        awayTactics,
        homeActive,
        awayActive,
        homeBench,
        awayBench,
        stats,
        events,
        addEvent,
        trackers,
        prng,
        config,
        {
          getHomeSubs: () => homeSubsRemaining,
          setHomeSubs: (v: number) => { homeSubsRemaining = v; },
          getAwaySubs: () => awaySubsRemaining,
          setAwaySubs: (v: number) => { awaySubsRemaining = v; },
          homeWindowsUsed,
          awayWindowsUsed,
          baseMaxSubs: rules.maxSubstitutionsRegular,
          isExtraTime: false,
        }
      );
    }

    // Second Half Stoppage Time
    for (let added = 1; added <= secondHalfAddedTime; added++) {
      simulateMatchMinute(
        90,
        added,
        home,
        away,
        homeTactics,
        awayTactics,
        homeActive,
        awayActive,
        homeBench,
        awayBench,
        stats,
        events,
        addEvent,
        trackers,
        prng,
        config,
        {
          getHomeSubs: () => homeSubsRemaining,
          setHomeSubs: (v: number) => { homeSubsRemaining = v; },
          getAwaySubs: () => awaySubsRemaining,
          setAwaySubs: (v: number) => { awaySubsRemaining = v; },
          homeWindowsUsed,
          awayWindowsUsed,
          baseMaxSubs: rules.maxSubstitutionsRegular,
          isExtraTime: false,
        }
      );
    }

    const regularTimeHomeScore = stats.homeScore;
    const regularTimeAwayScore = stats.awayScore;
    let extraTimePlayed = false;
    let penaltyShootoutPlayed = false;
    let extraTimeHomeScore: number | undefined;
    let extraTimeAwayScore: number | undefined;
    let penaltyHomeScore: number | undefined;
    let penaltyAwayScore: number | undefined;
    let penaltyAttempts: MatchPenaltyAttempt[] | undefined;
    let winnerClubId: string | undefined;

    // Check Extra Time requirement
    const requiresExtraTime = rules.allowExtraTime && stats.homeScore === stats.awayScore;

    if (requiresExtraTime) {
      extraTimePlayed = true;
      phaseEngine.transitionTo('FULL_TIME_PENDING_EXTRA_TIME');
      addEvent(90, 0, 'FULL_TIME', home.clubId, home.clubName, {
        addedMinute: secondHalfAddedTime,
        detail: `Full time: ${home.clubName} ${stats.homeScore} - ${stats.awayScore} ${away.clubName}. Match heads into Extra Time!`,
      });

      // Grant extra time substitution and window if allowed by competition rules
      if (rules.extraTimeAdditionalSub) {
        homeSubsRemaining += 1;
        awaySubsRemaining += 1;
      }

      // Extra Time 1st Half (91 - 105)
      phaseEngine.transitionTo('EXTRA_TIME_FIRST_HALF');
      addEvent(91, 0, 'EXTRA_TIME_START', home.clubId, home.clubName, {
        detail: `Extra Time First Period begins`,
      });

      for (let minute = 91; minute <= 105; minute++) {
        simulateMatchMinute(
          minute,
          undefined,
          home,
          away,
          homeTactics,
          awayTactics,
          homeActive,
          awayActive,
          homeBench,
          awayBench,
          stats,
          events,
          addEvent,
          trackers,
          prng,
          config,
          {
            getHomeSubs: () => homeSubsRemaining,
            setHomeSubs: (v: number) => { homeSubsRemaining = v; },
            getAwaySubs: () => awaySubsRemaining,
            setAwaySubs: (v: number) => { awaySubsRemaining = v; },
            homeWindowsUsed,
            awayWindowsUsed,
            baseMaxSubs: rules.maxSubstitutionsRegular + 1,
            isExtraTime: true,
          }
        );
      }

      phaseEngine.transitionTo('EXTRA_TIME_HALF_TIME');
      addEvent(105, 0, 'EXTRA_TIME_HALF_TIME', home.clubId, home.clubName, {
        detail: `Extra Time Interval: ${home.clubName} ${stats.homeScore} - ${stats.awayScore} ${away.clubName}`,
      });

      // Extra Time 2nd Half (106 - 120)
      phaseEngine.transitionTo('EXTRA_TIME_SECOND_HALF');
      for (let minute = 106; minute <= 120; minute++) {
        simulateMatchMinute(
          minute,
          undefined,
          home,
          away,
          homeTactics,
          awayTactics,
          homeActive,
          awayActive,
          homeBench,
          awayBench,
          stats,
          events,
          addEvent,
          trackers,
          prng,
          config,
          {
            getHomeSubs: () => homeSubsRemaining,
            setHomeSubs: (v: number) => { homeSubsRemaining = v; },
            getAwaySubs: () => awaySubsRemaining,
            setAwaySubs: (v: number) => { awaySubsRemaining = v; },
            homeWindowsUsed,
            awayWindowsUsed,
            baseMaxSubs: rules.maxSubstitutionsRegular + 1,
            isExtraTime: true,
          }
        );
      }

      addEvent(120, 0, 'EXTRA_TIME_END', home.clubId, home.clubName, {
        detail: `End of Extra Time: ${home.clubName} ${stats.homeScore} - ${stats.awayScore} ${away.clubName}`,
      });

      extraTimeHomeScore = stats.homeScore;
      extraTimeAwayScore = stats.awayScore;

      // Check Penalty Shootout requirement
      if (rules.allowPenalties && stats.homeScore === stats.awayScore) {
        penaltyShootoutPlayed = true;
        phaseEngine.transitionTo('PENALTY_SHOOTOUT');
        addEvent(120, 1, 'PENALTY_SHOOTOUT_START', home.clubId, home.clubName, {
          detail: `Scores level after 120 minutes. Match will be decided by Penalty Shootout!`,
        });

        // Simulate Shootout
        const shootout = PenaltyShootoutEngine.simulate(home, away, prng);
        penaltyHomeScore = shootout.homeScore;
        penaltyAwayScore = shootout.awayScore;
        penaltyAttempts = shootout.attempts;
        winnerClubId = shootout.winnerClubId;

        // Record each penalty attempt as an event
        for (const att of shootout.attempts) {
          const detail = att.isScored
            ? `Penalty scored by ${att.shooterName}! (${att.teamName})`
            : `Penalty saved/missed by ${att.shooterName}!`;

          addEvent(120, att.attemptNumber, att.isScored ? 'PENALTY_SCORED' : 'PENALTY_MISSED', att.teamId, att.teamName, {
            primaryPlayerId: att.shooterId,
            primaryPlayerName: att.shooterName,
            secondaryPlayerId: att.gkId,
            secondaryPlayerName: att.gkName,
            detail,
          });
        }
      } else if (stats.homeScore !== stats.awayScore) {
        winnerClubId = stats.homeScore > stats.awayScore ? home.clubId : away.clubId;
      }
    } else {
      addEvent(90, 0, 'FULL_TIME', home.clubId, home.clubName, {
        addedMinute: secondHalfAddedTime,
        detail: `Full-time: ${home.clubName} ${stats.homeScore} - ${stats.awayScore} ${away.clubName}`,
      });
      if (stats.homeScore !== stats.awayScore) {
        winnerClubId = stats.homeScore > stats.awayScore ? home.clubId : away.clubId;
      }
    }

    phaseEngine.transitionTo('COMPLETED');

    // Finalize possession and pass completion statistics
    const posSplit = computePossessionSplit(homeActive, awayActive, homeTactics, awayTactics);
    stats.homePossessionPct = posSplit.homePossessionPct;
    stats.awayPossessionPct = posSplit.awayPossessionPct;

    const totalMinutesSimulated = extraTimePlayed ? 120 : 90;
    const basePassCount = Math.round(prng.nextInt(780, 920) * (totalMinutesSimulated / 90));
    const homePassCompPct = homeTactics.passingStyle === 'SHORT' ? 0.86 : 0.83;
    const awayPassCompPct = awayTactics.passingStyle === 'SHORT' ? 0.84 : 0.81;

    stats.homePassesCompleted = Math.round(basePassCount * (stats.homePossessionPct / 100) * homePassCompPct);
    stats.awayPassesCompleted = Math.round(basePassCount * (stats.awayPossessionPct / 100) * awayPassCompPct);

    // Distribute passes among active players into trackers
    distributePlayerPasses(homeActive, stats.homePassesCompleted, Math.round(basePassCount * (stats.homePossessionPct / 100)), trackers, prng);
    distributePlayerPasses(awayActive, stats.awayPassesCompleted, Math.round(basePassCount * (stats.awayPossessionPct / 100)), trackers, prng);

    // Record final condition back into performance trackers
    const allPlayers = [...homeActive, ...awayActive, ...homeBench, ...awayBench];
    for (const p of allPlayers) {
      const t = trackers.get(p.id);
      if (t) t.conditionEnd = Math.round(p.condition);
    }

    // Calculate player performance ratings
    const playerPerformances = PlayerPerformanceEngine.calculatePerformances(
      trackers,
      events,
      totalMinutesSimulated,
      stats.homeScore,
      stats.awayScore,
      home.clubId,
      away.clubId
    );

    const motm = PlayerPerformanceEngine.determineManOfTheMatch(
      playerPerformances,
      home.clubId,
      home.clubName,
      away.clubId,
      away.clubName
    );

    // Generate input state fingerprint
    const fingerprintParts = [
      home.clubId,
      home.starters.map(p => p.id).join(','),
      JSON.stringify(home.tactics),
      away.clubId,
      away.starters.map(p => p.id).join(','),
      JSON.stringify(away.tactics),
      config.seed.toString(),
      JSON.stringify(rules),
    ];
    const inputFingerprint = generateSimpleHash(fingerprintParts.join('|'));

    const completedAt = new Date().toISOString();

    return {
      simulationId: `sim-${config.fixtureId || 'match'}-${config.seed}`,
      careerId: config.careerId || 'career-active',
      fixtureId: config.fixtureId || 'fixture-active',
      competitionId: rules.competitionId,
      season: rules.season || '2024/2025',
      engineVersion: this.VERSION,
      seed: config.seed,
      inputFingerprint,
      status: 'COMPLETED',
      homeClubId: home.clubId,
      homeClubName: home.clubName,
      awayClubId: away.clubId,
      awayClubName: away.clubName,
      homeScore: stats.homeScore,
      awayScore: stats.awayScore,
      regularTimeHomeScore,
      regularTimeAwayScore,
      extraTimePlayed,
      extraTimeHomeScore,
      extraTimeAwayScore,
      penaltyShootoutPlayed,
      penaltyHomeScore,
      penaltyAwayScore,
      penaltyAttempts,
      winnerClubId,
      stats,
      events,
      playerPerformances,
      manOfTheMatch: motm,
      startedAt,
      completedAt,
    };
  }
}
