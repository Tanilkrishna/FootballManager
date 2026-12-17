import {
  MatchSimulationEngine,
  PreMatchValidator,
  RecoveryEngine,
  CompetitionConfigRegistry,
} from '@fbm/engine';
import type {
  DetailedMatchResult,
  DetailedMatchEvent,
  PlayerMatchPerformance,
  TeamLineup,
  SimPlayer,
  TacticalDecisionContext,
  MatchCompetitionRules,
  StandingEntry,
} from '@fbm/engine';
import { worldRepository } from '../db/client.ts';
import { CareerService } from './career.service.ts';
import { MatchdayService } from './matchday.service.ts';

export interface FullMatchReport {
  simulationId: string;
  careerId: string;
  fixtureId: string;
  competitionId: string;
  season: string;
  engineVersion: string;
  homeClub: {
    id: string;
    name: string;
    shortName: string;
    score: number;
    penaltyScore?: number | null;
  };
  awayClub: {
    id: string;
    name: string;
    shortName: string;
    score: number;
    penaltyScore?: number | null;
  };
  winnerClubId?: string;
  extraTimePlayed: boolean;
  penaltyShootoutPlayed: boolean;
  status: 'COMPLETED';
  stats: any;
  events: DetailedMatchEvent[];
  playerPerformances: PlayerMatchPerformance[];
  manOfTheMatch?: {
    playerId: string;
    playerName: string;
    clubId: string;
    clubName: string;
    rating: number;
    summary: string;
  };
  leagueTableImpact?: {
    standings: StandingEntry[];
  };
}

export class MatchSimulationService {
  /**
   * Simulates a football match deterministically, updates career state,
   * and persists the result atomically with idempotency and concurrency protection.
   * Supports both human-managed fixtures (requiring READY preparation) and AI-vs-AI fixtures.
   */
  public static async simulateMatch(
    saveId: string,
    fixtureId: string,
    options?: {
      lockTimeoutMs?: number;
    }
  ): Promise<DetailedMatchResult> {
    // 1. Idempotency Check: if match is already simulated, return existing result without re-executing
    const existingSim = await worldRepository.loadMatchSimulation(saveId, fixtureId);
    if (existingSim && existingSim.status === 'COMPLETED') {
      try {
        const parsed = JSON.parse(existingSim.payloadJson) as DetailedMatchResult;
        return parsed;
      } catch {
        // If JSON corrupted, proceed with world check
      }
    }

    // 2. Load World and Metadata
    const { world, metadata, version } = await CareerService.loadCareerWorld(saveId);
    const managedClubId = metadata.clubId;

    const fixture = world.fixtures.find(f => f.id === fixtureId);
    if (!fixture) {
      throw new Error(`FixtureNotFound: Fixture "${fixtureId}" not found in career "${saveId}".`);
    }

    if (fixture.status === 'COMPLETED') {
      // Fixture already marked completed in world
      if (existingSim) {
        return JSON.parse(existingSim.payloadJson);
      }
      throw new Error(`FixtureAlreadyCompleted: Fixture "${fixtureId}" is already completed.`);
    }

    if (fixture.status !== 'SCHEDULED') {
      throw new Error(`InvalidFixtureStatus: Cannot simulate fixture with status "${fixture.status}".`);
    }

    // 3. Determine Human vs AI participation
    const isHumanInvolved = fixture.homeClubId === managedClubId || fixture.awayClubId === managedClubId;
    const isHumanHome = fixture.homeClubId === managedClubId;

    let humanLineup: TeamLineup | undefined;

    if (isHumanInvolved) {
      // Human-managed club fixture requires pre-match preparation marked READY
      const prep = await MatchdayService.getPreparation(saveId, fixtureId);
      if (prep.preparationStatus !== 'READY') {
        throw new Error(
          `PreMatchPreparationNotReady: Match preparation must be marked READY before kickoff (current status: "${prep.preparationStatus}").`
        );
      }

      // Re-validate lineup to protect against last-minute bans or injuries
      const validation = PreMatchValidator.validate({
        saveId,
        world,
        fixtureId,
        clubId: managedClubId,
        preparation: prep,
        expectedVersion: prep.version,
      });

      if (!validation.valid) {
        throw new Error(
          `InvalidLineupState: Lineup validation failed: ${validation.errors.join('; ')}`
        );
      }

      const managedPlayers = world.players.filter(p => p.clubId === managedClubId);
      const starterMap = new Map(managedPlayers.map(p => [p.id, p]));
      const humanStarters = prep.startingXI
        .map(slot => (slot.playerId ? starterMap.get(slot.playerId) : undefined))
        .filter((p): p is SimPlayer => p !== undefined)
        .map(p => ({ ...p }));

      const humanSubs = prep.substitutePlayerIds
        .map(subId => starterMap.get(subId))
        .filter((p): p is SimPlayer => p !== undefined)
        .map(p => ({ ...p }));

      const humanRoles: Record<string, string> = {};
      const humanAssignedPositions: Record<string, any> = {};
      for (const slot of prep.startingXI) {
        if (slot.playerId && slot.role) {
          humanRoles[slot.playerId] = slot.role;
        }
        if (slot.playerId && slot.assignedPosition) {
          humanAssignedPositions[slot.playerId] = slot.assignedPosition;
        }
      }

      const homeClub = world.clubs.find(c => c.id === fixture.homeClubId);
      const awayClub = world.clubs.find(c => c.id === fixture.awayClubId);

      humanLineup = {
        clubId: managedClubId,
        clubName: (isHumanHome ? homeClub?.name : awayClub?.name) || 'Managed Club',
        tactics: prep.teamInstructions,
        starters: humanStarters,
        substitutes: humanSubs,
        captainId: prep.captainId,
        viceCaptainId: prep.viceCaptainId,
        roles: humanRoles,
        assignedPositions: humanAssignedPositions,
        setPieces: prep.setPieces,
        tacticalFamiliarity: (world as any).getClubTacticalFamiliarity?.(managedClubId) ?? 75,
      };
    }

    // 4. Derive deterministic simulation seed
    const fixtureSeed = (world.seed + (fixture.round || 1) * 73 + (fixture.matchday || 1) * 197) >>> 0;

    // 5. Acquire Simulation Lock in SQLite for Concurrency & Idempotency
    const lockResult = await worldRepository.acquireSimulationLock({
      id: `sim-${saveId}-${fixture.id}-${fixtureSeed}`,
      careerId: saveId,
      fixtureId: fixture.id,
      homeClubId: fixture.homeClubId,
      awayClubId: fixture.awayClubId,
      seed: fixtureSeed,
      engineVersion: MatchSimulationEngine.VERSION,
      inputFingerprint: `match-${fixture.id}-v${version}`,
      lockTimeoutMs: options?.lockTimeoutMs,
    });

    if (lockResult === 'ALREADY_COMPLETED') {
      const completed = await worldRepository.loadMatchSimulation(saveId, fixtureId);
      if (completed) return JSON.parse(completed.payloadJson);
    }

    if (lockResult === 'CONCURRENT_IN_PROGRESS') {
      throw new Error(`ConcurrentSimulationConflict: Simulation is currently in progress for fixture "${fixtureId}".`);
    }

    // 6. Build Home and Away Team Lineups from authoritative eligible pool
    const homeClub = world.clubs.find(c => c.id === fixture.homeClubId);
    const awayClub = world.clubs.find(c => c.id === fixture.awayClubId);
    const matchDateStr = fixture.scheduledDate instanceof Date
      ? fixture.scheduledDate.toISOString().split('T')[0]
      : String(fixture.scheduledDate).split('T')[0];
    const homePlayers = world.getEligiblePlayersForMatch(
      fixture.homeClubId,
      fixture.competitionId,
      fixture.season || world.currentSeason,
      matchDateStr
    );
    const awayPlayers = world.getEligiblePlayersForMatch(
      fixture.awayClubId,
      fixture.competitionId,
      fixture.season || world.currentSeason,
      matchDateStr
    );

    const buildAILineup = (
      clubId: string,
      clubName: string,
      players: SimPlayer[],
      isHome: boolean,
      opponentClubId: string,
      opponentReputation: number
    ): TeamLineup => {
      const manager = world.getManager(clubId);
      if (manager) {
        const congestion = RecoveryEngine.checkCongestion(clubId, new Date(fixture.scheduledDate), world.fixtures);
        const context: TacticalDecisionContext = {
          isHome,
          opponentClubId,
          opponentReputation,
          ownReputation: (isHome ? homeClub?.reputation : awayClub?.reputation) || 75,
          fixtureImportance: 'NORMAL',
          competitionId: fixture.competitionId,
        };
        const { lineup } = manager.prepareMatchSelection(players, context, congestion);
        return {
          ...lineup,
          starters: lineup.starters.map(p => ({ ...p })),
          substitutes: lineup.substitutes.map(p => ({ ...p })),
        };
      }
      return {
        clubId,
        clubName,
        tactics: {
          formation: '4-3-3',
          mentality: 'BALANCED',
          tempo: 'NORMAL',
          pressingIntensity: 'BALANCED',
        },
        starters: players.slice(0, 11).map(p => ({ ...p })),
        substitutes: players.slice(11, 20).map(p => ({ ...p })),
      };
    };

    let homeLineup: TeamLineup;
    let awayLineup: TeamLineup;

    if (isHumanInvolved) {
      if (isHumanHome) {
        homeLineup = humanLineup!;
        awayLineup = buildAILineup(
          fixture.awayClubId,
          awayClub?.name || 'Away Club',
          awayPlayers,
          false,
          fixture.homeClubId,
          homeClub?.reputation || 75
        );
      } else {
        homeLineup = buildAILineup(
          fixture.homeClubId,
          homeClub?.name || 'Home Club',
          homePlayers,
          true,
          fixture.awayClubId,
          awayClub?.reputation || 75
        );
        awayLineup = humanLineup!;
      }
    } else {
      // AI vs AI Fixture! Both teams selected by AI managers
      homeLineup = buildAILineup(
        fixture.homeClubId,
        homeClub?.name || 'Home Club',
        homePlayers,
        true,
        fixture.awayClubId,
        awayClub?.reputation || 75
      );
      awayLineup = buildAILineup(
        fixture.awayClubId,
        awayClub?.name || 'Away Club',
        awayPlayers,
        false,
        fixture.homeClubId,
        homeClub?.reputation || 75
      );
    }

    // 7. Check Competition Regulations (Substitutions, Extra Time, Penalties)
    const compConfig = CompetitionConfigRegistry.getConfig(fixture.competitionId, fixture.season);
    const isKnockout = compConfig
      ? compConfig.format === 'KNOCKOUT' || compConfig.format === 'TWO_LEGGED_KNOCKOUT' || Boolean(compConfig.knockoutStages?.length)
      : false;

    const rules: Partial<MatchCompetitionRules> = {
      competitionId: fixture.competitionId,
      season: fixture.season,
      isKnockout,
      allowExtraTime: isKnockout,
      allowPenalties: isKnockout,
      maxSubstitutesBench: compConfig?.maxBenchSubstitutes || (compConfig?.competitionId === 'GB1' ? 9 : 7),
      maxSubstitutionsRegular: compConfig?.maxInMatchSubstitutions || 5,
      maxStoppageWindowsRegular: 3,
      extraTimeAdditionalSub: true,
      extraTimeAdditionalWindow: true,
    };

    // 8. Execute Deterministic Simulation
    const homeManager = world.getManager(fixture.homeClubId);
    const awayManager = world.getManager(fixture.awayClubId);

    const result = MatchSimulationEngine.simulate(homeLineup, awayLineup, {
      seed: fixtureSeed,
      careerId: saveId,
      fixtureId: fixture.id,
      competitionId: fixture.competitionId,
      season: fixture.season,
      rules,
      homeSubDecider: (!isHumanInvolved || !isHumanHome) && homeManager ? s => homeManager.makeSubstitutionDecision(s) : undefined,
      awaySubDecider: (!isHumanInvolved || isHumanHome) && awayManager ? s => awayManager.makeSubstitutionDecision(s) : undefined,
    });

    // 9. Update Career World State Consistently
    // Update fixture
    fixture.homeScore = result.homeScore;
    fixture.awayScore = result.awayScore;
    fixture.status = 'COMPLETED';
    fixture.matchEventsJson = JSON.stringify(result.events);
    if (result.extraTimePlayed) fixture.extraTime = true;
    if (result.penaltyShootoutPlayed) {
      fixture.penaltyHomeScore = result.penaltyHomeScore;
      fixture.penaltyAwayScore = result.penaltyAwayScore;
    }

    // Update league table / competition standings
    world.competitionManager.recordMatchResult(fixture, result.homeScore, result.awayScore);

    // Note: Player lifecycle mutations (fatigue/sharpness, XP/progression, injuries,
    // disciplinary cards, and suspension servicing) are authoritatively owned and executed
    // by PostMatchProcessingService to prevent duplicate post-match state mutations.

    // 10. Atomic Persistence Dual-Commit with Rollback Safety
    const payloadJson = JSON.stringify(result);

    try {
      // 10a. Save Match Simulation Record
      await worldRepository.saveMatchSimulation({
        id: result.simulationId,
        careerId: saveId,
        fixtureId: fixture.id,
        homeClubId: fixture.homeClubId,
        awayClubId: fixture.awayClubId,
        seed: result.seed,
        engineVersion: result.engineVersion,
        inputFingerprint: result.inputFingerprint,
        status: 'COMPLETED',
        homeScore: result.homeScore,
        awayScore: result.awayScore,
        regularTimeHomeScore: result.regularTimeHomeScore,
        regularTimeAwayScore: result.regularTimeAwayScore,
        extraTimePlayed: result.extraTimePlayed,
        extraTimeHomeScore: result.extraTimeHomeScore,
        extraTimeAwayScore: result.extraTimeAwayScore,
        penaltyShootoutPlayed: result.penaltyShootoutPlayed,
        penaltyHomeScore: result.penaltyHomeScore,
        penaltyAwayScore: result.penaltyAwayScore,
        winnerClubId: result.winnerClubId,
        payloadJson,
      });

      // 10b. Save Career World Snapshot
      await CareerService.saveCareerWorld(saveId, world, metadata, version);
    } catch (persistError: any) {
      // Rollback SQLite simulation record on world snapshot failure
      try {
        await worldRepository.deleteMatchSimulation(saveId, fixture.id);
      } catch {
        // safe cleanup
      }
      throw new Error(`SimulationPersistenceFailure: Failed to atomically persist match simulation: ${persistError.message}`);
    }

    return result;
  }

  /**
   * Loads a persisted match simulation.
   */
  public static async getMatchSimulation(
    saveId: string,
    fixtureId: string
  ): Promise<DetailedMatchResult | null> {
    const record = await worldRepository.loadMatchSimulation(saveId, fixtureId);
    if (!record) return null;
    return JSON.parse(record.payloadJson) as DetailedMatchResult;
  }

  /**
   * Retrieves the event timeline for a completed match.
   */
  public static async getMatchEvents(
    saveId: string,
    fixtureId: string
  ): Promise<DetailedMatchEvent[]> {
    const sim = await this.getMatchSimulation(saveId, fixtureId);
    if (!sim) {
      throw new Error(`SimulationNotFound: Match simulation not found for fixture "${fixtureId}".`);
    }
    return sim.events;
  }

  /**
   * Retrieves match statistics and player performance records.
   */
  public static async getMatchStatistics(
    saveId: string,
    fixtureId: string
  ): Promise<{ stats: any; playerPerformances: PlayerMatchPerformance[] }> {
    const sim = await this.getMatchSimulation(saveId, fixtureId);
    if (!sim) {
      throw new Error(`SimulationNotFound: Match simulation not found for fixture "${fixtureId}".`);
    }
    return {
      stats: sim.stats,
      playerPerformances: sim.playerPerformances,
    };
  }

  /**
   * Retrieves full post-match report including score, MOTM, player ratings, and standings impact.
   */
  public static async getMatchReport(
    saveId: string,
    fixtureId: string
  ): Promise<FullMatchReport> {
    const sim = await this.getMatchSimulation(saveId, fixtureId);
    if (!sim) {
      throw new Error(`SimulationNotFound: Match simulation not found for fixture "${fixtureId}".`);
    }

    const { world } = await CareerService.loadCareerWorld(saveId);
    const standings = world.competitionManager.getStandings(sim.competitionId);

    return {
      simulationId: sim.simulationId,
      careerId: sim.careerId,
      fixtureId: sim.fixtureId,
      competitionId: sim.competitionId,
      season: sim.season,
      engineVersion: sim.engineVersion,
      homeClub: {
        id: sim.homeClubId,
        name: sim.homeClubName,
        shortName: world.clubs.find(c => c.id === sim.homeClubId)?.shortName || sim.homeClubName,
        score: sim.homeScore,
        penaltyScore: sim.penaltyHomeScore,
      },
      awayClub: {
        id: sim.awayClubId,
        name: sim.awayClubName,
        shortName: world.clubs.find(c => c.id === sim.awayClubId)?.shortName || sim.awayClubName,
        score: sim.awayScore,
        penaltyScore: sim.penaltyAwayScore,
      },
      winnerClubId: sim.winnerClubId,
      extraTimePlayed: sim.extraTimePlayed,
      penaltyShootoutPlayed: sim.penaltyShootoutPlayed,
      status: 'COMPLETED',
      stats: sim.stats,
      events: sim.events,
      playerPerformances: sim.playerPerformances,
      manOfTheMatch: sim.manOfTheMatch,
      leagueTableImpact: {
        standings,
      },
    };
  }
}
